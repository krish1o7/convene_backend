// ===== CONVENE BACKEND: routes/engage.js =====
// Live engagement during a session: audience Q&A (ask + upvote, sorted by
// demand) and polls (vote once, see live results). Questions are sorted by
// upvote count so the room's collective interest decides what gets answered,
// and poll results are computed from voter sets so a user counts exactly once.
import express from 'express';
import mongoose from 'mongoose';
import Question from '../models/Question.js';
import Poll from '../models/Poll.js';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a question for the client, annotated for the signed-in user.
const questionView = (q, me) => ({
  id: String(q._id),
  body: q.body,
  status: q.status,
  askedByName: q.askedBy && q.askedBy.name ? q.askedBy.name : 'Attendee',
  mine: q.askedBy && String(q.askedBy._id || q.askedBy) === me,
  upvotes: (q.upvotes || []).length,
  upvotedByMe: (q.upvotes || []).some((u) => String(u) === me),
  createdAt: q.createdAt
});

// Shape a poll with per-option counts and the user's current choice.
const pollView = (p, me) => {
  const options = (p.options || []).map((o, index) => ({
    index,
    text: o.text,
    votes: (o.votes || []).length,
    votedByMe: (o.votes || []).some((u) => String(u) === me)
  }));
  const total = options.reduce((sum, o) => sum + o.votes, 0);
  return {
    id: String(p._id),
    question: p.question,
    closed: p.closed,
    total,
    myVote: options.find((o) => o.votedByMe)?.index ?? null,
    options,
    createdAt: p.createdAt
  };
};

// Ask a question in a session's live Q&A.
router.post('/questions', async (req, res) => {
  const me = String(req.user._id);
  const { session, body } = req.body || {};
  if (!session || !mongoose.isValidObjectId(session)) return res.status(400).json({ message: 'Valid session required' });
  if (!body || !body.trim()) return res.status(400).json({ message: 'Question body required' });
  const sess = await Session.findById(session);
  if (!sess) return res.status(404).json({ message: 'Session not found' });
  const q = await Question.create({ event: sess.event, session, askedBy: me, body: body.trim() });
  res.json(questionView({ ...q.toObject(), askedBy: req.user }, me));
});

// List a session's questions, most-upvoted first (then newest).
router.get('/questions', async (req, res) => {
  const me = String(req.user._id);
  const { session } = req.query;
  if (!session || !mongoose.isValidObjectId(session)) return res.status(400).json({ message: 'Valid session required' });
  const questions = await Question.find({ session }).populate('askedBy', 'name');
  const view = questions.map((q) => questionView(q, me));
  view.sort((a, b) => b.upvotes - a.upvotes || new Date(b.createdAt) - new Date(a.createdAt));
  res.json(view);
});

// Toggle my upvote on a question.
router.post('/questions/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  const q = await Question.findById(req.params.id).populate('askedBy', 'name');
  if (!q) return res.status(404).json({ message: 'Question not found' });
  const had = q.upvotes.some((u) => String(u) === me);
  q.upvotes = had ? q.upvotes.filter((u) => String(u) !== me) : [...q.upvotes, req.user._id];
  await q.save();
  res.json(questionView(q, me));
});

// List a session's polls.
router.get('/polls', async (req, res) => {
  const me = String(req.user._id);
  const { session } = req.query;
  if (!session || !mongoose.isValidObjectId(session)) return res.status(400).json({ message: 'Valid session required' });
  const polls = await Poll.find({ session }).sort({ createdAt: -1 });
  res.json(polls.map((p) => pollView(p, me)));
});

// Vote on a poll option. A user holds at most one vote: voting moves it.
router.post('/polls/:id/vote', async (req, res) => {
  const me = String(req.user._id);
  const { optionIndex } = req.body || {};
  const poll = await Poll.findById(req.params.id);
  if (!poll) return res.status(404).json({ message: 'Poll not found' });
  if (poll.closed) return res.status(400).json({ message: 'Poll is closed' });
  if (typeof optionIndex !== 'number' || optionIndex < 0 || optionIndex >= poll.options.length) {
    return res.status(400).json({ message: 'Invalid option' });
  }
  poll.options.forEach((o, index) => {
    o.votes = (o.votes || []).filter((u) => String(u) !== me);
    if (index === optionIndex) o.votes.push(req.user._id);
  });
  await poll.save();
  res.json(pollView(poll, me));
});

// Create a poll for a session (organizer action). Options arrive as strings.
router.post('/polls', async (req, res) => {
  const me = String(req.user._id);
  const { session, question, options } = req.body || {};
  if (!session || !mongoose.isValidObjectId(session)) return res.status(400).json({ message: 'Valid session required' });
  if (!question || !question.trim()) return res.status(400).json({ message: 'Question required' });
  const opts = (options || []).map((t) => String(t).trim()).filter(Boolean);
  if (opts.length < 2) return res.status(400).json({ message: 'At least two options required' });
  const sess = await Session.findById(session);
  if (!sess) return res.status(404).json({ message: 'Session not found' });
  const poll = await Poll.create({
    event: sess.event,
    session,
    question: question.trim(),
    options: opts.map((text) => ({ text, votes: [] }))
  });
  res.json(pollView(poll, me));
});

export default router;
