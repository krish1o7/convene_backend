// ===== CONVENE BACKEND: routes/waitlist.js =====
// Room capacity and waitlists for popular sessions. Browse the sessions that have
// a capacity row (each annotated with its fill and the signed-in user's status),
// register for one (overflowing onto the waitlist when full), and leave one. When
// a registered attendee leaves and frees a seat, the first waitlisted user is
// promoted into it and notified via the 'program' notification category. The
// registered/waitlist lists are toggleable sets, so a user appears at most once.
import express from 'express';
import mongoose from 'mongoose';
import SessionCapacity from '../models/SessionCapacity.js';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Where does this user stand on a capacity row?
const statusFor = (cap, me) => {
  if ((cap.registered || []).some((u) => String(u) === me)) return 'registered';
  if ((cap.waitlist || []).some((u) => String(u) === me)) return 'waitlisted';
  return 'none';
};

// Shape a capacity row for the client, annotated for the signed-in user. The
// session's title rides along (populated) so the list needs no second fetch.
const capacityView = (cap, me) => {
  const session = cap.session && cap.session.title ? cap.session : null;
  return {
    id: String(cap._id),
    sessionId: String(session ? session._id : cap.session),
    title: session ? session.title : 'Session',
    capacity: cap.capacity,
    registeredCount: (cap.registered || []).length,
    waitlistCount: (cap.waitlist || []).length,
    isFull: (cap.registered || []).length >= cap.capacity,
    status: statusFor(cap, me)
  };
};

// GET /?event=  — every capacity-managed session in an event, each with its fill
// and my status. Ordered by title for a stable browse list.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const caps = await SessionCapacity.find({ event }).populate('session', 'title');
  const views = caps
    .map((c) => capacityView(c, me))
    .sort((a, b) => a.title.localeCompare(b.title));
  res.json(views);
});

// POST /:sessionId/register  — claim a confirmed seat; if the session is full,
// join the waitlist instead. Idempotent: already-registered or already-waitlisted
// users just get their current status back.
router.post('/:sessionId/register', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.sessionId)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const cap = await SessionCapacity.findOne({ session: req.params.sessionId });
  if (!cap) return res.status(404).json({ message: 'Session is not capacity-managed' });

  const status = statusFor(cap, me);
  if (status === 'none') {
    if (cap.registered.length < cap.capacity) {
      cap.registered.push(req.user._id);
    } else {
      cap.waitlist.push(req.user._id);
    }
    await cap.save();
  }
  await cap.populate('session', 'title');
  res.json(capacityView(cap, me));
});

// POST /:sessionId/leave  — drop out of a session. Leaving a confirmed seat frees
// it: the first waitlisted user is promoted into the seat and notified. Leaving
// the waitlist simply removes you. Idempotent for users with no standing.
router.post('/:sessionId/leave', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.sessionId)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const cap = await SessionCapacity.findOne({ session: req.params.sessionId });
  if (!cap) return res.status(404).json({ message: 'Session is not capacity-managed' });

  const wasRegistered = cap.registered.some((u) => String(u) === me);
  cap.registered = cap.registered.filter((u) => String(u) !== me);
  cap.waitlist = cap.waitlist.filter((u) => String(u) !== me);

  // Freeing a confirmed seat promotes the first waitlisted user, if any.
  let promoted = null;
  if (wasRegistered && cap.registered.length < cap.capacity && cap.waitlist.length > 0) {
    promoted = cap.waitlist.shift();
    cap.registered.push(promoted);
  }
  await cap.save();
  await cap.populate('session', 'title');

  // Notify the promoted attendee that a seat opened up for them.
  if (promoted) {
    const title = cap.session && cap.session.title ? cap.session.title : 'a session';
    await createNotification(promoted, {
      eventId: String(cap.event),
      title: 'A seat opened up',
      body: `You're now registered for ${title}.`,
      category: 'program',
      sourceType: 'sessionCapacity',
      sourceId: String(cap._id)
    });
  }

  res.json(capacityView(cap, me));
});

export default router;
