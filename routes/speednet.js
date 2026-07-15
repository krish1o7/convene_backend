// ===== CONVENE BACKEND: routes/speednet.js =====
// Speed Networking — attendees browse upcoming timed speed-networking sessions for
// an event and sign up for one. Once signed up they're matched into short 1:1
// rounds (the matching itself happens live on the day; this surface manages the
// roster). Each session is annotated for the signed-in user with how many people
// have joined, how many spots remain, and whether they've joined it. Joining is a
// toggle and is idempotent per direction; the route enforces capacity so a full
// session can't be over-booked (you can always release a spot you already hold).
import express from 'express';
import mongoose from 'mongoose';
import SpeedNetSession from '../models/SpeedNetSession.js';
import SpeedNetSignup from '../models/SpeedNetSignup.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the client, annotated for the signed-in user.
const sessionView = (s, me) => {
  const participantCount = (s.participants || []).length;
  return {
    id: String(s._id),
    title: s.title,
    startTime: s.startTime,
    roundMinutes: s.roundMinutes,
    capacity: s.capacity,
    participantCount,
    spotsLeft: Math.max(0, s.capacity - participantCount),
    joined: (s.participants || []).some((u) => String(u) === me),
    createdAt: s.createdAt
  };
};

// GET /?event=  — upcoming speed-networking sessions for an event, soonest first,
// each with its participant count, spots left, and whether I've joined it. Demo
// fallback: if nothing is upcoming (e.g. the seeded dates aren't "today"), surface
// the earliest sessions so the board isn't empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const upcoming = await SpeedNetSession.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });

  // Fall back to the earliest sessions when none are upcoming.
  const sessions = upcoming.length
    ? upcoming
    : await SpeedNetSession.find({ event }).sort({ startTime: 1 });

  res.json(sessions.map((s) => sessionView(s, me)));
});

// POST /:id/join  — toggle joining a session (idempotent per direction). Joining
// is rejected if the session is full; releasing a spot you already hold always
// works. The SpeedNetSignup trail is kept in sync with the authoritative roster.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const session = await SpeedNetSession.findById(req.params.id);
  if (!session) return res.status(404).json({ message: 'Session not found' });

  // Authorization: only attendees of the session's event may join it (prevents
  // joining — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: session.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to sign up for speed networking' });
  }

  const already = session.participants.some((u) => String(u) === me);
  if (already) {
    // Leave the session.
    const updated = await SpeedNetSession.findByIdAndUpdate(
      session._id,
      { $pull: { participants: req.user._id } },
      { new: true }
    );
    await SpeedNetSignup.deleteOne({ user: req.user._id, session: session._id });
    return res.json(sessionView(updated, me));
  }

  // Join atomically: only add the user if they are not already in AND the session
  // is below capacity, evaluated server-side in one operation. This closes the
  // TOCTOU race where two concurrent joins could both pass a separate length check.
  const joined = await SpeedNetSession.findOneAndUpdate(
    {
      _id: session._id,
      participants: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$participants' }, '$capacity'] }
    },
    { $addToSet: { participants: req.user._id } },
    { new: true }
  );
  if (!joined) {
    return res.status(409).json({ message: 'Session is full' });
  }

  // Record the per-user signup trail (idempotent; the unique index guards dupes).
  await SpeedNetSignup.updateOne(
    { user: req.user._id, session: session._id },
    { $setOnInsert: { user: req.user._id, event: session.event, session: session._id } },
    { upsert: true }
  );

  res.json(sessionView(joined, me));
});

export default router;
