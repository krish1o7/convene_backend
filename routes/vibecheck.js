// ===== CONVENE BACKEND: routes/vibecheck.js =====
// Vibe Check — a one-tap "vibe" reaction per session with a live aggregate,
// distinct from formal star ratings. Attendees pick one of four vibes on an
// engagement scale (lost → ok → engaged → inspired) for a session; tapping
// again upserts their pick. The GET returns, for a session, the four vibe
// options with their live counts, the user's current pick (if any), and the
// total. POST upserts the signed-in attendee's vibe and requires they be a
// member of the event (so vibes only come from people actually attending).
import express from 'express';
import mongoose from 'mongoose';
import SessionVibe from '../models/SessionVibe.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The four vibes on the engagement scale, low → high. The order is meaningful:
// it drives the aggregate bar and the button row in the client.
const VIBE_OPTIONS = ['lost', 'ok', 'engaged', 'inspired'];

// Build the aggregate payload for a session, annotated for the signed-in user.
// `counts` is a map of vibe → count derived from the stored vibes; `myVibe` is
// the user's current pick (or null). The options array is always the full set,
// in scale order, so the UI can render every button even at zero count.
const vibeAggregate = (sessionId, counts, total, myVibe) => ({
  session: String(sessionId),
  total,
  myVibe: myVibe || null,
  options: VIBE_OPTIONS.map((vibe) => ({
    vibe,
    count: counts[vibe] || 0
  }))
});

// GET /?event=<id>&session=<opt>
// Returns the vibe aggregate for one session. If no session is given, the
// event's earliest session is used so the screen is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Resolve the target session: the one asked for, else the event's earliest.
  let session = null;
  const requested = req.query.session;
  if (requested && mongoose.isValidObjectId(requested)) {
    session = await Session.findOne({ _id: requested, event });
  }
  if (!session) {
    session = await Session.findOne({ event }).sort({ startTime: 1 });
  }
  if (!session) {
    return res.status(404).json({ message: 'No sessions for this event' });
  }

  const vibes = await SessionVibe.find({ event, session: session._id });
  const counts = {};
  let myVibe = null;
  for (const v of vibes) {
    counts[v.vibe] = (counts[v.vibe] || 0) + 1;
    if (String(v.user) === me) myVibe = v.vibe;
  }

  res.json({
    ...vibeAggregate(session._id, counts, vibes.length, myVibe),
    sessionTitle: session.title,
    sessionRoom: session.room || ''
  });
});

// POST /  {event, session, vibe}  — upsert the signed-in attendee's vibe for a
// session. One vibe per user per session: a repeat tap overwrites the prior
// pick. Requires EventMembership so only attendees of the event can react.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session, vibe } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  if (!VIBE_OPTIONS.includes(vibe)) {
    return res.status(400).json({ message: 'Valid vibe required' });
  }

  // The session must belong to the event (prevents cross-event vibe writes).
  const target = await Session.findOne({ _id: session, event });
  if (!target) return res.status(404).json({ message: 'Session not found' });

  // Authorization: only members of the event may react to its sessions.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to check in your vibe' });
  }

  // Upsert atomically on the (session, user) key so a repeat tap overwrites the
  // prior pick rather than inserting a duplicate.
  await SessionVibe.findOneAndUpdate(
    { event, session, user: req.user._id },
    { $set: { vibe } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const vibes = await SessionVibe.find({ event, session });
  const counts = {};
  let myVibe = null;
  for (const v of vibes) {
    counts[v.vibe] = (counts[v.vibe] || 0) + 1;
    if (String(v.user) === me) myVibe = v.vibe;
  }

  res.json({
    ...vibeAggregate(session, counts, vibes.length, myVibe),
    sessionTitle: target.title,
    sessionRoom: target.room || ''
  });
});

export default router;
