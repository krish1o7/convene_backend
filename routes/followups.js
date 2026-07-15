// ===== CONVENE BACKEND: routes/followups.js =====
// Follow-up Reminders — after meeting someone at an event, an attendee jots a
// reminder to stay in touch. Each follow-up is owner-scoped: only the user who
// created it can read, update, or delete it. List the signed-in user's follow-ups
// for an event (open ones first, then done), create a new one, edit it / mark it
// done, or delete it.
import express from 'express';
import mongoose from 'mongoose';
import FollowUp from '../models/FollowUp.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a follow-up for the client, keyed by `id`.
const followUpView = (f) => ({
  id: String(f._id),
  personName: f.personName,
  note: f.note || '',
  dueDate: f.dueDate || null,
  done: f.done,
  createdAt: f.createdAt
});

// Parse an optional incoming due date into a Date or null. An empty string or
// null clears the date; an unparseable value is treated as "leave unset".
const parseDueDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

// GET /?event=  — the signed-in user's follow-ups for an event, open first then
// done; within each group, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  // Sort open (done:false) ahead of done (done:true), then newest first.
  const followUps = await FollowUp.find({ user: me, event }).sort({ done: 1, createdAt: -1 });
  res.json(followUps.map(followUpView));
});

// POST /  {event, personName, note, dueDate}  — create a new follow-up for the
// signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, personName, note, dueDate } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!personName || !personName.trim()) {
    return res.status(400).json({ message: 'Person name required' });
  }

  const followUp = await FollowUp.create({
    user: me,
    event,
    personName: personName.trim(),
    note: (note || '').trim(),
    dueDate: parseDueDate(dueDate),
    done: false
  });
  res.json(followUpView(followUp));
});

// PATCH /:id  {done, note, dueDate}  — update a follow-up. Owner only. Any subset
// of fields may be supplied; omitted fields are left untouched.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid follow-up' });
  }
  const followUp = await FollowUp.findById(req.params.id);
  if (!followUp) return res.status(404).json({ message: 'Follow-up not found' });

  // Authorization: only the owner may modify their follow-up (prevents IDOR).
  if (String(followUp.user) !== me) {
    return res.status(403).json({ message: 'Not your follow-up' });
  }

  const { done, note, dueDate } = req.body || {};

  if (done !== undefined) followUp.done = !!done;
  if (note !== undefined) followUp.note = String(note).trim();
  if (dueDate !== undefined) followUp.dueDate = parseDueDate(dueDate);

  await followUp.save();
  res.json(followUpView(followUp));
});

// DELETE /:id  — remove a follow-up. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid follow-up' });
  }
  const followUp = await FollowUp.findById(req.params.id);
  if (!followUp) return res.status(404).json({ message: 'Follow-up not found' });

  // Authorization: only the owner may delete their follow-up.
  if (String(followUp.user) !== me) {
    return res.status(403).json({ message: 'Not your follow-up' });
  }

  await followUp.deleteOne();
  res.json({ ok: true, id: String(followUp._id) });
});

export default router;
