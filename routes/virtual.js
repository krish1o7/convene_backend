// ===== CONVENE BACKEND: routes/virtual.js =====
// Virtual Hub — a board of which of an event's sessions are streamed for remote
// attendees, with links to watch. Any attendee who has joined the event can read
// the board (this is member-generated/event-scoped content, so membership is
// required). Each stream is projected with a computed `status` of live/upcoming/
// ended derived from server time and the organizer's `live` flag, and the board
// is ordered so live and soonest-upcoming streams come first. Demo fallback: if
// nothing is live or upcoming (e.g. the seeded program's dates aren't "today"),
// the earliest streams are surfaced so the hub is never empty during a demo.
import express from 'express';
import mongoose from 'mongoose';
import VirtualStream from '../models/VirtualStream.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Derive a stream's status from server time and the organizer's live flag.
const virtualStatus = (s, now) => {
  if (s.live) return 'live';
  return new Date(s.startTime) > now ? 'upcoming' : 'ended';
};

// Shape a stream for the client, keyed by `id` with a computed status.
const virtualStreamView = (s, now) => ({
  id: String(s._id),
  sessionTitle: s.sessionTitle,
  room: s.room || '',
  startTime: s.startTime,
  watchUrl: s.watchUrl || '',
  live: !!s.live,
  status: virtualStatus(s, now),
  createdAt: s.createdAt
});

// GET /?event=  — streamed sessions for an event, live/soonest first. Falls back
// to the earliest streams when none are live or upcoming so the board isn't
// empty during a demo. Requires event membership (member-scoped content).
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees who have joined the event may read its hub.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the virtual hub' });
  }

  const streams = await VirtualStream.find({ event }).sort({ startTime: 1 }).lean();
  const now = new Date();

  const live = [];
  const upcoming = [];
  const ended = [];
  for (const s of streams) {
    const status = virtualStatus(s, now);
    if (status === 'live') live.push(s);
    else if (status === 'upcoming') upcoming.push(s);
    else ended.push(s);
  }

  live.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  upcoming.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  ended.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));

  // Demo fallback: nothing live or upcoming — surface the earliest streams so
  // the hub isn't empty when the seeded program's dates are not "today".
  let ordered;
  if (live.length === 0 && upcoming.length === 0 && ended.length > 0) {
    ordered = streams.slice().sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  } else {
    ordered = [...live, ...upcoming, ...ended];
  }

  res.json(ordered.map((s) => virtualStreamView(s, now)));
});

export default router;
