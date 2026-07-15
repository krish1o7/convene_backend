// ===== CONVENE BACKEND: routes/askspeaker.js =====
// Ask a Speaker — pre-submit and upvote questions for speakers / sessions ahead
// of time (distinct from live, in-session Q&A). Browse an event's queued
// questions (optionally narrowed to one session), most-upvoted first, each
// annotated with an upvote count, whether the signed-in user has voted, and
// whether it's theirs. Submit a question (optionally anonymous), and toggle your
// upvote. Upvotes are a toggleable set, so each direction is idempotent and
// counts each person exactly once.
import express from 'express';
import mongoose from 'mongoose';
import SpeakerQuestion from '../models/SpeakerQuestion.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a question for the client, annotated for the signed-in user. Anonymous
// questions hide the author's name, but `isMine` still lets the asker spot theirs.
const questionView = (q, me) => {
  const mine = q.author && String(q.author._id || q.author) === me;
  return {
    id: String(q._id),
    session: q.session ? String(q.session) : null,
    speakerName: q.speakerName || '',
    authorName: q.anonymous ? 'Anonymous' : (q.author && q.author.name ? q.author.name : 'Attendee'),
    anonymous: !!q.anonymous,
    text: q.text,
    upvoteCount: (q.upvotes || []).length,
    voted: (q.upvotes || []).some((u) => String(u) === me),
    answered: !!q.answered,
    isMine: mine,
    createdAt: q.createdAt
  };
};

// GET /?event=&session=  — an event's queued questions, most-upvoted first (ties
// broken by newest). When `session` is supplied, narrows to that session.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const query = { event };
  if (session) {
    if (!mongoose.isValidObjectId(session)) {
      return res.status(400).json({ message: 'Invalid session' });
    }
    query.session = session;
  }
  const questions = await SpeakerQuestion.find(query)
    .sort({ createdAt: -1 })
    .populate('author', 'name');

  const shaped = questions
    .map((q) => questionView(q, me))
    .sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, session, speakerName, text, anonymous}  — queue a question. The
// asker auto-upvotes their own so it starts with a count of one.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session, speakerName, text, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Question text required' });
  if (session && !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Invalid session' });
  }

  // Authorization: only attendees of the event may post questions (prevents
  // cross-event spam / ballot stuffing from non-attendees).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to ask a question' });
  }

  const question = await SpeakerQuestion.create({
    event,
    session: session || undefined,
    speakerName: (speakerName || '').trim(),
    author: req.user._id,
    anonymous: !!anonymous,
    text: text.trim(),
    upvotes: [req.user._id],
    answered: false
  });

  res.json(questionView({ ...question.toObject(), author: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction).
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid question' });
  }
  const question = await SpeakerQuestion.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found' });

  // Authorization: only attendees of the question's event may upvote it.
  const member = await EventMembership.findOne({ user: req.user._id, event: question.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on questions' });
  }

  const already = question.upvotes.some((u) => String(u) === me);
  if (already) {
    question.upvotes = question.upvotes.filter((u) => String(u) !== me);
  } else {
    question.upvotes.push(req.user._id);
  }
  await question.save();
  await question.populate('author', 'name');
  res.json(questionView(question, me));
});

export default router;
