// ===== CONVENE BACKEND: routes/liveattendance.js =====
// Live Attendance — a per-session, opt-in headcount. For an event, list its
// sessions each annotated with how many people are marked "here now" and whether
// the signed-in user is among them. Attendees mark present (idempotent upsert)
// or leave (delete). Counts are live and opt-in: only people who tap "I'm here"
// are counted, and only members of the event may mark present or see the live
// member-generated headcount.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import LiveAttendance from '../models/LiveAttendance.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// "Here now" only counts presence refreshed within this rolling window, so stale
// markers age out of the live count without anyone having to tap "leave".
const HERE_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours

// Shape a session for the client, annotated with its live headcount and whether
// the signed-in user is currently marked present.
const liveAttendanceSessionView = (s, count, here) => ({
  id: String(s._id),
  title: s.title,
  track: s.track || '',
  room: s.room || '',
  speakers: s.speakers || [],
  startTime: s.startTime,
  endTime: s.endTime,
  hereCount: count,
  here
});

// GET /?event=<id>  — the event's sessions (soonest first) each with a live
// "here now" count and whether I've marked present. Reading this member-generated
// headcount requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Gate reads of member-generated presence on membership of the event.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see live attendance' });
  }

  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();

  // Only count presence refreshed within the live window.
  const fresh = new Date(Date.now() - HERE_WINDOW_MS);
  const records = await LiveAttendance.find({ event, ts: { $gte: fresh } }).lean();

  const counts = new Map();
  const mine = new Set();
  for (const r of records) {
    const key = String(r.session);
    counts.set(key, (counts.get(key) || 0) + 1);
    if (String(r.user) === me) mine.add(key);
  }

  res.json(sessions.map((s) => {
    const key = String(s._id);
    return liveAttendanceSessionView(s, counts.get(key) || 0, mine.has(key));
  }));
});

// POST /:sessionId/here  — mark present in a session (idempotent upsert; the
// timestamp is refreshed on every call so the marker stays "live"). Requires
// membership of the session's event, which mutates the shared headcount.
router.post('/:sessionId/here', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.sessionId)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const session = await Session.findById(req.params.sessionId).lean();
  if (!session) return res.status(404).json({ message: 'Session not found' });

  // Authorization: only members of the session's event may mark present (this
  // mutates the event's shared, opt-in headcount).
  const member = await EventMembership.findOne({ user: req.user._id, event: session.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to mark attendance' });
  }

  // Idempotent upsert keyed on (session, user): one marker per person, with the
  // timestamp refreshed on every mark so concurrent calls converge on one record.
  await LiveAttendance.findOneAndUpdate(
    { session: session._id, user: req.user._id },
    { $set: { event: session.event, ts: new Date() } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const fresh = new Date(Date.now() - HERE_WINDOW_MS);
  const hereCount = await LiveAttendance.countDocuments({
    session: session._id, ts: { $gte: fresh }
  });
  res.json(liveAttendanceSessionView(session, hereCount, true));
});

// POST /:sessionId/leave  — remove my presence from a session. Idempotent: if I
// wasn't present, nothing changes.
router.post('/:sessionId/leave', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.sessionId)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const session = await Session.findById(req.params.sessionId).lean();
  if (!session) return res.status(404).json({ message: 'Session not found' });

  const member = await EventMembership.findOne({ user: req.user._id, event: session.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to mark attendance' });
  }

  await LiveAttendance.findOneAndDelete({ session: session._id, user: req.user._id });

  const fresh = new Date(Date.now() - HERE_WINDOW_MS);
  const hereCount = await LiveAttendance.countDocuments({
    session: session._id, ts: { $gte: fresh }
  });
  res.json(liveAttendanceSessionView(session, hereCount, false));
});

export default router;
