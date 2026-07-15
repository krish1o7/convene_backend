// ===== CONVENE BACKEND: routes/mentorshipfeedback.js =====
// Mentorship Feedback — an attendee's private reflections on mentorship sessions
// they had during an event (the companion to Mentorship Matching). Each entry is
// owner-private: list only the signed-in user's own entries for an event, and
// create a new one. Posting requires the user to be a member of the event (so you
// can only log reflections for conferences you actually joined), but the entry is
// never readable by anyone but its author. The rating is clamped to 1-5.
import express from 'express';
import mongoose from 'mongoose';
import MentorshipFeedback from '../models/MentorshipFeedback.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an entry for the client, keyed by `id`. Only ever returned to its author.
const feedbackView = (f) => ({
  id: String(f._id),
  mentorName: f.mentorName,
  rating: f.rating,
  helpful: !!f.helpful,
  notes: f.notes || '',
  createdAt: f.createdAt
});

// GET /?event=  — the signed-in user's own feedback entries for an event, newest
// first. Owner-scoped: the query is pinned to req.user so no one sees another
// attendee's private reflections.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const entries = await MentorshipFeedback.find({ user: me, event })
    .sort({ createdAt: -1 });
  res.json(entries.map(feedbackView));
});

// POST /  {event, mentorName, rating, helpful, notes}  — log a private reflection
// on a mentorship session. Requires event membership so reflections can only be
// logged for events the user joined; the entry is owned by the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, mentorName, rating, helpful, notes } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!mentorName || !mentorName.trim()) {
    return res.status(400).json({ message: 'Mentor name required' });
  }

  // Authorization: only attendees of this event may log feedback for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to log mentorship feedback' });
  }

  const n = Number(rating);
  const safeRating = Number.isFinite(n) ? Math.max(1, Math.min(5, Math.round(n))) : 3;

  const entry = await MentorshipFeedback.create({
    user: me,
    event,
    mentorName: mentorName.trim(),
    rating: safeRating,
    helpful: helpful === undefined ? true : !!helpful,
    notes: (notes || '').trim()
  });
  res.json(feedbackView(entry));
});

export default router;
