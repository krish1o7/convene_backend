// ===== CONVENE BACKEND: routes/compare.js =====
// Session Comparison — let an attendee compare overlapping/competing sessions
// side by side to decide which to attend. No new model: this reads the existing
// Session model and projects a comparison-friendly shape.
//   GET /?event=&ids=     returns the requested sessions (in slot/time order),
//                          each flagged `conflictsWithPrevious` when its time
//                          window overlaps the one before it, plus an `overlaps`
//                          boolean matrix so the UI can highlight any pair.
//   GET /slots?event=     returns the time slots that have 2+ concurrent sessions
//                          (clusters of mutually-overlapping sessions) so the UI
//                          can suggest comparisons.
// Reads are gated by EventMembership: you must have joined the event whose
// sessions you are comparing (no cross-event peeking at private programs).
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the comparison UI, keyed by `id`.
const sessionView = (s) => ({
  id: String(s._id),
  title: s.title,
  track: s.track || '',
  room: s.room || '',
  startTime: s.startTime,
  endTime: s.endTime,
  speakers: s.speakers || [],
  tags: s.tags || []
});

// Do two sessions' [startTime, endTime) windows overlap?
const overlaps = (a, b) =>
  new Date(a.startTime) < new Date(b.endTime) &&
  new Date(b.startTime) < new Date(a.endTime);

// Is the signed-in user a member of this event? (read gate)
const isMember = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({ user: userId, event: eventId });
  return !!membership;
};

// GET /?event=<id>&ids=<comma-separated session ids>
// Returns the requested sessions ordered by start time, each annotated with a
// `conflictsWithPrevious` flag (its window overlaps the one immediately before
// it in the ordering) and an `overlaps` matrix (overlaps[i][j] === true when
// session i and session j compete for the same time). Invalid/foreign ids are
// silently dropped so the comparison only ever shows real sessions in the event.
router.get('/', async (req, res) => {
  const { event, ids } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  // Authorization: only members of the event may compare its sessions.
  if (!(await isMember(req.user._id, event))) {
    return res.status(403).json({ message: 'Join this event to compare sessions' });
  }

  const idList = String(ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && mongoose.isValidObjectId(s));
  if (idList.length === 0) {
    return res.json({ sessions: [], overlaps: [] });
  }

  // Scope strictly to this event so a foreign id can never be smuggled in.
  const found = await Session.find({ _id: { $in: idList }, event }).lean();
  const sessions = found.map(sessionView).sort(
    (a, b) => new Date(a.startTime) - new Date(b.startTime)
  );

  // Pairwise overlap matrix (symmetric, diagonal false).
  const matrix = sessions.map((a, i) =>
    sessions.map((b, j) => (i === j ? false : overlaps(a, b)))
  );

  // Per-session: does it clash with the session immediately before it in time?
  const shaped = sessions.map((s, i) => ({
    ...s,
    conflictsWithPrevious: i > 0 ? overlaps(sessions[i - 1], s) : false
  }));

  res.json({ sessions: shaped, overlaps: matrix });
});

// GET /slots?event=<id>
// Returns clusters of 2+ mutually-overlapping sessions (competing time slots) so
// the UI can suggest comparisons. Each cluster carries its span and the sessions
// in it. Demo fallback: if the program has no overlapping slots at all, surface
// the earliest few sessions as a single suggestion group so the screen is never
// empty for the demo's past-dated program.
router.get('/slots', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  // Authorization: only members of the event may inspect its program.
  if (!(await isMember(req.user._id, event))) {
    return res.status(403).json({ message: 'Join this event to compare sessions' });
  }

  const sessions = (await Session.find({ event }).sort({ startTime: 1 }).lean())
    .map(sessionView);

  // Greedy sweep: grow a cluster while the next session overlaps the cluster's
  // current span, then keep clusters that hold 2+ competing sessions.
  const clusters = [];
  let current = [];
  let spanEnd = null;
  for (const s of sessions) {
    const start = new Date(s.startTime);
    const end = new Date(s.endTime);
    if (current.length === 0) {
      current = [s];
      spanEnd = end;
    } else if (start < spanEnd) {
      current.push(s);
      if (end > spanEnd) spanEnd = end;
    } else {
      if (current.length >= 2) clusters.push(current);
      current = [s];
      spanEnd = end;
    }
  }
  if (current.length >= 2) clusters.push(current);

  let slots = clusters.map((group, i) => ({
    id: `slot-${i}`,
    startTime: group[0].startTime,
    endTime: group.reduce(
      (mx, s) => (new Date(s.endTime) > new Date(mx) ? s.endTime : mx),
      group[0].endTime
    ),
    count: group.length,
    sessions: group
  }));

  // Demo fallback: no competing slots — suggest the earliest few sessions so the
  // comparison picker is never empty during a demo.
  if (slots.length === 0 && sessions.length > 0) {
    const sample = sessions.slice(0, Math.min(3, sessions.length));
    slots = [{
      id: 'slot-0',
      startTime: sample[0].startTime,
      endTime: sample[sample.length - 1].endTime,
      count: sample.length,
      sessions: sample
    }];
  }

  res.json(slots);
});

export default router;
