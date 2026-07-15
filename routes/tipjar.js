// ===== CONVENE BACKEND: routes/tipjar.js =====
// Tip Jar — send a speaker a small, symbolic "tip" (a token of thanks). These
// are NOT real payments: `amountTokens` (1/3/5) is just a gesture of
// appreciation. Attendees pick a speaker from the event's sessions, choose a
// token amount, add a short message, and send. The list endpoint returns the
// FROM-user's OWN sent tips (member-generated content is owner-scoped here) plus
// the event-wide total of tokens given so the UI can show collective gratitude.
// Sending requires EventMembership (you must have joined the event to thank its
// speakers). A speaker helper exposes the distinct speaker names for the picker.
import express from 'express';
import mongoose from 'mongoose';
import SpeakerTip from '../models/SpeakerTip.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const TIP_AMOUNTS = [1, 3, 5];

// Shape a tip for the client, keyed by `id`.
const tipView = (t) => ({
  id: String(t._id),
  speakerName: t.speakerName,
  amountTokens: t.amountTokens,
  message: t.message || '',
  createdAt: t.createdAt
});

// GET /?event=  — the signed-in user's OWN sent tips for an event (newest first),
// plus the event-wide total of tokens given across all attendees.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Owner-scoped read: a user only sees the tips they themselves sent.
  const tips = await SpeakerTip.find({ event, fromUser: me }).sort({ createdAt: -1 });

  // The collective total of tokens given for this event (across everyone).
  const agg = await SpeakerTip.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(event)) } },
    { $group: { _id: null, total: { $sum: '$amountTokens' }, count: { $sum: 1 } } }
  ]);
  const totals = agg[0] || { total: 0, count: 0 };

  res.json({
    tips: tips.map(tipView),
    eventTotalTokens: totals.total,
    eventTipCount: totals.count
  });
});

// GET /speakers?event=  — distinct speaker names across the event's sessions, for
// the picker. Read-only and derived from Sessions (no speaker accounts needed).
router.get('/speakers', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const sessions = await Session.find({ event }).sort({ startTime: 1 });

  // name -> first session title that speaker appears on (for context in the list).
  const byName = new Map();
  for (const s of sessions) {
    for (const raw of s.speakers || []) {
      const name = String(raw).trim();
      if (!name) continue;
      if (!byName.has(name)) byName.set(name, { name, sessionTitle: s.title });
    }
  }

  const speakers = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  res.json(speakers);
});

// POST /  {event, speakerName, amountTokens, message}  — send a symbolic tip to a
// speaker. Requires EventMembership: only attendees who joined the event may
// thank its speakers.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, speakerName, amountTokens, message } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!speakerName || !String(speakerName).trim()) {
    return res.status(400).json({ message: 'Speaker required' });
  }

  // Authorization: only attendees of the event may send tips.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to thank its speakers' });
  }

  const n = Number(amountTokens);
  const safeAmount = TIP_AMOUNTS.includes(n) ? n : 1;
  const safeMessage = typeof message === 'string' ? message.trim().slice(0, 280) : '';

  const tip = await SpeakerTip.create({
    event,
    fromUser: me,
    speakerName: String(speakerName).trim().slice(0, 200),
    amountTokens: safeAmount,
    message: safeMessage
  });

  res.json(tipView(tip));
});

export default router;
