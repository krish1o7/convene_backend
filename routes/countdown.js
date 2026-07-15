// ===== CONVENE BACKEND: routes/countdown.js =====
// Countdown — a live countdown to the conference plus its key-moment milestones
// (opening, keynotes, socials, closing, deadlines). Returns the event's start/end
// and the milestones sorted by time, each projected and annotated with a computed
// status of past/now/upcoming relative to server time, plus the id of the next
// upcoming milestone so the client can pick its big ticking target. Reading a
// member-curated event timeline requires having joined the event. Demo fallback:
// if nothing is upcoming, the whole timeline is still returned (the client falls
// back to the earliest milestone) so the screen is never empty during a demo.
import express from 'express';
import mongoose from 'mongoose';
import Milestone from '../models/Milestone.js';
import Event from '../models/Event.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// A milestone counts as "now" if server time is within this window of its time.
const NOW_WINDOW_MS = 30 * 60 * 1000; // ±30 minutes around the moment

// Derive a milestone's status from its time against the current moment.
const milestoneStatus = (time, now) => {
  const t = new Date(time).getTime();
  if (Math.abs(t - now) <= NOW_WINDOW_MS) return 'now';
  return t < now ? 'past' : 'upcoming';
};

// Shape a milestone for the client, keyed by `id` and annotated with status.
const milestoneView = (m, now) => ({
  id: String(m._id),
  title: m.title,
  kind: m.kind,
  time: m.time,
  status: milestoneStatus(m.time, now)
});

// GET /?event=<id>
// Returns { eventName, startDate, endDate, serverTime, nextId, milestones }
// where milestones are sorted by time and each carries a past/now/upcoming
// status. `nextId` is the soonest upcoming milestone (or null), the natural
// target for the big live countdown. Reading requires event membership.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the timeline is event-scoped, member-curated content — only
  // attendees who have joined the event may read it.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its countdown' });
  }

  const ev = await Event.findById(event);
  if (!ev) return res.status(404).json({ message: 'Event not found' });

  const milestones = await Milestone.find({ event }).sort({ time: 1 });
  const now = Date.now();

  // The soonest upcoming milestone is the live countdown's target. Demo fallback:
  // if nothing is upcoming, leave nextId null and let the client fall back to the
  // earliest milestone, so the timeline still renders.
  const nextUpcoming = milestones.find((m) => new Date(m.time).getTime() > now);

  res.json({
    eventName: ev.name,
    startDate: ev.startDate || null,
    endDate: ev.endDate || null,
    serverTime: new Date(now),
    nextId: nextUpcoming ? String(nextUpcoming._id) : null,
    milestones: milestones.map((m) => milestoneView(m, now))
  });
});

export default router;
