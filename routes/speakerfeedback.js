// ===== CONVENE BACKEND: routes/speakerfeedback.js =====
// Speaker Feedback — private, constructive feedback from an attendee to a
// speaker about one of their sessions. This is NOT a public board: the GET
// endpoint only ever returns the signed-in user's OWN submitted feedback (others'
// feedback is never exposed), and POST records a new piece of feedback for an
// event the user has joined. Posting requires EventMembership so only attendees
// of an event can leave feedback for its speakers. Feedback is delivered
// privately to the speaker/organizers off-app; the app surface is just the
// sender's own history.
import express from 'express';
import mongoose from 'mongoose';
import SpeakerFeedback from '../models/SpeakerFeedback.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a piece of feedback for the client, keyed by `id`. Only ever called on
// the signed-in user's own documents, so all fields are safe to return.
const feedbackView = (f) => ({
  id: String(f._id),
  speakerName: f.speakerName,
  sessionTitle: f.sessionTitle,
  rating: f.rating,
  text: f.text,
  anonymous: !!f.anonymous,
  createdAt: f.createdAt
});

// GET /?event=  — the signed-in user's OWN submitted feedback for an event,
// newest first. Never exposes other users' feedback (scoped by fromUser).
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const feedback = await SpeakerFeedback.find({ fromUser: me, event })
    .sort({ createdAt: -1 });
  res.json(feedback.map(feedbackView));
});

// POST /  {event, speakerName, sessionTitle, rating, text, anonymous}  — leave
// private feedback for a speaker. Requires EventMembership: only attendees of the
// event may leave feedback for its speakers.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, speakerName, sessionTitle, rating, text, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!speakerName || !speakerName.trim()) {
    return res.status(400).json({ message: 'Speaker required' });
  }
  if (!sessionTitle || !sessionTitle.trim()) {
    return res.status(400).json({ message: 'Session required' });
  }
  if (!text || !text.trim()) {
    return res.status(400).json({ message: 'Feedback text required' });
  }
  const n = Number(rating);
  if (!Number.isFinite(n) || n < 1 || n > 5) {
    return res.status(400).json({ message: 'Rating must be 1–5' });
  }

  // Authorization: only attendees of the event may leave speaker feedback.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to leave speaker feedback' });
  }

  const feedback = await SpeakerFeedback.create({
    event,
    fromUser: me,
    speakerName: speakerName.trim(),
    sessionTitle: sessionTitle.trim(),
    rating: Math.round(n),
    text: text.trim(),
    anonymous: !!anonymous
  });

  res.json(feedbackView(feedback));
});

export default router;
