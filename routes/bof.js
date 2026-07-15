// ===== CONVENE BACKEND: routes/bof.js =====
// Birds of a Feather — attendee-proposed, ad-hoc unconference sessions inside an
// event. Browse an event's sessions (each annotated with an upvote count and
// whether the signed-in user has voted / joined), sort by newest or by most
// upvotes, propose a new session, and toggle your upvote or your attendance.
// Upvotes and attendance are toggleable sets, so each is idempotent per
// direction and counts each person exactly once.
import express from 'express';
import mongoose from 'mongoose';
import BofSession from '../models/BofSession.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the client, annotated for the signed-in user.
const sessionView = (s, me) => ({
  id: String(s._id),
  title: s.title,
  description: s.description || '',
  room: s.room || '',
  time: s.time || null,
  proposerName: s.proposer && s.proposer.name ? s.proposer.name : 'Attendee',
  mine: s.proposer && String(s.proposer._id || s.proposer) === me,
  upvoteCount: (s.upvotes || []).length,
  attendeeCount: (s.attendees || []).length,
  voted: (s.upvotes || []).some((u) => String(u) === me),
  joined: (s.attendees || []).some((u) => String(u) === me),
  createdAt: s.createdAt
});

// GET /?event=&sort=  — an event's sessions. `sort=top` orders by most upvotes
// (ties broken by newest); otherwise newest first.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, sort } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const sessions = await BofSession.find({ event })
    .sort({ createdAt: -1 })
    .populate('proposer', 'name');

  let shaped = sessions.map((s) => sessionView(s, me));
  if (sort === 'top') {
    shaped = shaped.sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  }
  res.json(shaped);
});

// POST /  {event, title, description, room, time}  — propose a session. The
// proposer auto-joins as the first attendee so the card reflects their interest.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, title, description, room, time } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Session title required' });

  const session = await BofSession.create({
    event,
    proposer: req.user._id,
    title: title.trim(),
    description: (description || '').trim(),
    room: (room || '').trim(),
    time: time ? new Date(time) : undefined,
    upvotes: [req.user._id],
    attendees: [req.user._id]
  });

  res.json(sessionView({ ...session.toObject(), proposer: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction).
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const session = await BofSession.findById(req.params.id);
  if (!session) return res.status(404).json({ message: 'Session not found' });

  const already = session.upvotes.some((u) => String(u) === me);
  if (already) {
    session.upvotes = session.upvotes.filter((u) => String(u) !== me);
  } else {
    session.upvotes.push(req.user._id);
  }
  await session.save();
  await session.populate('proposer', 'name');
  res.json(sessionView(session, me));
});

// POST /:id/join  — toggle your attendance (idempotent per direction). When you
// join a session you didn't propose, the proposer is notified so they know
// interest is building.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const session = await BofSession.findById(req.params.id);
  if (!session) return res.status(404).json({ message: 'Session not found' });

  const already = session.attendees.some((u) => String(u) === me);
  if (already) {
    session.attendees = session.attendees.filter((u) => String(u) !== me);
  } else {
    session.attendees.push(req.user._id);
  }
  await session.save();
  await session.populate('proposer', 'name');

  // Notify the proposer when someone new joins their session.
  if (!already && String(session.proposer._id || session.proposer) !== me) {
    await createNotification(String(session.proposer._id || session.proposer), {
      eventId: String(session.event),
      title: `${req.user.name || 'Someone'} joined your Birds of a Feather session`,
      body: session.title,
      category: 'community',
      sourceType: 'bofSession',
      sourceId: String(session._id)
    });
  }

  res.json(sessionView(session, me));
});

export default router;
