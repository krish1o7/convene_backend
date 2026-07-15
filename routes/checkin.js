// ===== CONVENE BACKEND: routes/checkin.js =====
// Session Check-in — a verified attendance record, distinct from the event/badge
// check-in. Attendees check into individual sessions to build a personal record
// of which talks they were in the room for. List an event's sessions, each
// annotated for the signed-in user with whether they've checked in and a total
// check-in count across all attendees, plus the user's own attendance count.
// Checking in records one row per (user, session) atomically via an upsert, so
// it's idempotent — checking in twice is a no-op and never double-counts.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import SessionCheckin from '../models/SessionCheckin.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the client, annotated for the signed-in user with whether
// they've checked in and how many attendees have in total.
const sessionView = (s, checkedIn, checkedInCount) => ({
  id: String(s._id),
  title: s.title,
  track: s.track || '',
  room: s.room || '',
  speakers: s.speakers || [],
  startTime: s.startTime,
  endTime: s.endTime,
  checkedIn,
  checkedInCount
});

// GET /?event=  — the event's sessions, soonest first, each annotated with the
// signed-in user's check-in state and a total check-in count, plus the user's
// own attendance count for the event.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();

  // The set of session ids the signed-in user has checked into.
  const myCheckins = await SessionCheckin.find({ user: me, event }).select('session').lean();
  const mine = new Set(myCheckins.map((c) => String(c.session)));

  // Total check-ins per session across all attendees (one aggregate pass).
  const counts = await SessionCheckin.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(event)) } },
    { $group: { _id: '$session', count: { $sum: 1 } } }
  ]);
  const countBySession = new Map(counts.map((c) => [String(c._id), c.count]));

  const shaped = sessions.map((s) =>
    sessionView(s, mine.has(String(s._id)), countBySession.get(String(s._id)) || 0)
  );

  res.json({ sessions: shaped, attendanceCount: mine.size });
});

// POST /:sessionId  — record a check-in for the signed-in user. Requires the
// requester to be a member of the session's event (no cross-event check-ins),
// and is idempotent: the (user, session) row is created via an atomic upsert, so
// checking in again simply returns the existing record without double-counting.
router.post('/:sessionId', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.sessionId)) {
    return res.status(400).json({ message: 'Invalid session' });
  }

  const session = await Session.findById(req.params.sessionId);
  if (!session) return res.status(404).json({ message: 'Session not found' });

  // Authorization: only attendees who have joined the session's event may check
  // in (prevents building an attendance record for an event you never joined).
  const member = await EventMembership.findOne({ user: me, event: session.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to check into sessions' });
  }

  // Record the check-in atomically: upsert the unique (user, session) row in one
  // operation so concurrent taps can't create duplicates and re-checking-in is a
  // harmless no-op. The unique index is the source of truth for idempotency.
  await SessionCheckin.findOneAndUpdate(
    { user: me, session: session._id },
    { $setOnInsert: { user: me, event: session.event, session: session._id, ts: new Date() } },
    { upsert: true, new: true }
  );

  // Re-derive the user's attendance count and this session's total so the client
  // can update its header and card without a second round-trip.
  const attendanceCount = await SessionCheckin.countDocuments({ user: me, event: session.event });
  const checkedInCount = await SessionCheckin.countDocuments({ session: session._id });

  res.json({ ...sessionView(session, true, checkedInCount), attendanceCount });
});

export default router;
