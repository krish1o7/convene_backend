// ===== CONVENE BACKEND: routes/expensesplitter.js =====
// Expense Splitter — split shared costs (dinners, taxis) with people you met at
// an event, distinct from the personal Expense Tracker. Each split bill is owned
// by the payer: only they can list, settle, or delete it. The server computes a
// per-person share (total / participant count) on read so it always matches the
// participant list. Creating a bill requires being an attendee of the event
// (EventMembership); settling a participant or deleting a bill is owner-only and
// uses an atomic findOneAndUpdate scoped to the payer so one user can never
// mutate another's bill.
import express from 'express';
import mongoose from 'mongoose';
import SplitBill from '../models/SplitBill.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a split bill for the client, keyed by `id`, with the computed per-person
// share and how much is still owed to the payer (unsettled shares).
const splitBillView = (b) => {
  const participants = b.participants || [];
  const count = participants.length;
  // Per-person share in cents; an empty bill splits to 0 (avoids divide-by-zero).
  const perPersonCents = count > 0 ? Math.round(b.totalCents / count) : 0;
  const owedCents = participants.reduce(
    (sum, p) => sum + (p.settled ? 0 : perPersonCents),
    0
  );
  return {
    id: String(b._id),
    title: b.title,
    totalCents: b.totalCents,
    perPersonCents,
    owedCents,
    participants: participants.map((p) => ({ name: p.name, settled: !!p.settled })),
    createdAt: b.createdAt
  };
};

// Normalize a participants payload (array of names, or array of {name,settled})
// into clean schema objects. Blank names are dropped.
const cleanParticipants = (raw) => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => {
      if (typeof p === 'string') return { name: p.trim(), settled: false };
      if (p && typeof p === 'object') {
        return { name: String(p.name || '').trim(), settled: !!p.settled };
      }
      return { name: '', settled: false };
    })
    .filter((p) => p.name.length > 0);
};

// GET /?event=  — the signed-in user's split bills for an event, newest first,
// each with its computed per-person share and amount still owed.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const bills = await SplitBill.find({ payer: me, event }).sort({ createdAt: -1 });
  res.json(bills.map(splitBillView));
});

// POST /  {event, title, totalCents, participants}  — create a split bill the
// signed-in user paid for. Requires attendance (EventMembership) of the event.
router.post('/', async (req, res) => {
  const { event, title, totalCents, participants } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Title required' });

  const cents = Number(totalCents);
  if (!Number.isFinite(cents) || cents < 0) {
    return res.status(400).json({ message: 'Valid total required' });
  }

  // Authorization: only attendees of the event may create a split bill in it.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to split a bill' });
  }

  const cleaned = cleanParticipants(participants);
  if (cleaned.length === 0) {
    return res.status(400).json({ message: 'At least one participant required' });
  }

  const bill = await SplitBill.create({
    event,
    payer: req.user._id,
    title: title.trim(),
    totalCents: Math.floor(cents),
    participants: cleaned
  });
  res.json(splitBillView(bill));
});

// POST /:id/settle  {name}  — mark a named participant as settled. Owner only:
// the update is scoped to { _id, payer: me } so it atomically no-ops for any
// bill that isn't the caller's.
router.post('/:id/settle', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid bill' });
  }
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: 'Participant name required' });
  }

  const bill = await SplitBill.findOne({ _id: req.params.id, payer: me });
  if (!bill) return res.status(404).json({ message: 'Bill not found' });

  const target = String(name).trim();
  const participant = bill.participants.find((p) => p.name === target);
  if (!participant) {
    return res.status(404).json({ message: 'Participant not found' });
  }

  // Toggle the participant's settled state and persist atomically, owner-scoped.
  const updated = await SplitBill.findOneAndUpdate(
    { _id: req.params.id, payer: me, 'participants.name': target },
    { $set: { 'participants.$.settled': !participant.settled } },
    { new: true }
  );
  if (!updated) return res.status(404).json({ message: 'Bill not found' });
  res.json(splitBillView(updated));
});

// DELETE /:id  — remove a split bill. Owner only (scoped to the payer).
router.delete('/:id', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid bill' });
  }
  const bill = await SplitBill.findOneAndDelete({ _id: req.params.id, payer: me });
  if (!bill) return res.status(404).json({ message: 'Bill not found' });
  res.json({ ok: true, id: String(bill._id) });
});

export default router;
