// ===== CONVENE BACKEND: routes/appfeedback.js =====
// App Feedback — report a bug, suggest an idea, or send praise about the Convene
// app itself (distinct from the in-event Suggestion Box). Feedback is
// owner-private: a user only ever reads back their own submissions, projected and
// keyed by `id`. Submitting requires being a member of the event you're reporting
// from (so feedback is anchored to a real event context). The app team advances a
// triage status (new → seen → resolved) out of band; the client just shows it.
import express from 'express';
import mongoose from 'mongoose';
import AppFeedback from '../models/AppFeedback.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['bug', 'idea', 'praise'];

// Shape a feedback item for the client, keyed by `id`.
const appFeedbackView = (f) => ({
  id: String(f._id),
  kind: f.kind,
  area: f.area || '',
  text: f.text,
  status: f.status,
  createdAt: f.createdAt
});

// GET /?event=  — the signed-in user's own feedback for an event, newest first.
// Owner-scoped: never returns anyone else's submissions.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const items = await AppFeedback.find({ user: me, event }).sort({ createdAt: -1 });
  res.json(items.map(appFeedbackView));
});

// POST /  {event, kind, area, text}  — submit feedback about the app. Requires
// EventMembership in the event so feedback is anchored to a real context.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, kind, area, text } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Feedback text required' });

  // Authorization: only members of the event may submit feedback from it.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to send app feedback' });
  }

  const safeKind = KINDS.includes(kind) ? kind : 'idea';

  const feedback = await AppFeedback.create({
    user: me,
    event,
    kind: safeKind,
    area: typeof area === 'string' ? area.trim() : '',
    text: text.trim(),
    status: 'new'
  });

  res.json(appFeedbackView(feedback));
});

export default router;
