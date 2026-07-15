// ===== CONVENE BACKEND: routes/leadscanner.js =====
// Lead Scanner — a demo sponsor-side tool where a sponsor rep records the people
// they meet at their booth (distinct from the attendee-side consent lead
// capture). Each lead is owner-scoped to the rep who captured it: only that rep
// ever reads their own pipeline back. List returns the rep's leads for an event
// (newest first) plus a tally of counts by interest heat (hot/warm/cold) for the
// header. Capturing a lead requires the rep to be a member of the event, so leads
// can only be recorded against conferences the user has actually joined.
import express from 'express';
import mongoose from 'mongoose';
import ScannedLead from '../models/ScannedLead.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const INTERESTS = ['hot', 'warm', 'cold'];

// Shape a lead for the client, keyed by `id`.
const leadView = (l) => ({
  id: String(l._id),
  attendeeName: l.attendeeName,
  company: l.company || '',
  interest: l.interest,
  note: l.note || '',
  createdAt: l.createdAt
});

// GET /?event=  — the signed-in rep's own captured leads for an event, newest
// first, plus a tally of counts by interest heat for the header.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Owner-scoped read: a rep only ever sees the leads they captured.
  const leads = await ScannedLead.find({ event, repUser: me }).sort({ createdAt: -1 });

  const counts = { hot: 0, warm: 0, cold: 0 };
  for (const l of leads) {
    if (counts[l.interest] !== undefined) counts[l.interest] += 1;
  }

  res.json({
    leads: leads.map(leadView),
    counts,
    total: leads.length
  });
});

// POST /  {event, attendeeName, company, interest, note}  — capture a new lead
// for the signed-in rep. Requires event membership so leads can only be recorded
// against conferences the rep has joined.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, attendeeName, company, interest, note } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!attendeeName || !attendeeName.trim()) {
    return res.status(400).json({ message: 'Attendee name required' });
  }

  // Authorization: only members of the event may capture leads at its booth.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to capture leads' });
  }

  const safeInterest = INTERESTS.includes(interest) ? interest : 'warm';

  const lead = await ScannedLead.create({
    event,
    repUser: me,
    attendeeName: attendeeName.trim(),
    company: (company || '').trim(),
    interest: safeInterest,
    note: (note || '').trim()
  });

  res.json(leadView(lead));
});

export default router;
