// ===== CONVENE BACKEND: routes/livepolls.js =====
// Live Polls — organizer-pushed audience polls with real-time bar results,
// distinct from the existing Q&A. Attendees browse an event's polls (each option
// annotated with its vote count, percentage of the total, and whether they
// picked it, plus a totalVotes and an open flag) and cast a single vote that they
// can change while the poll is open. Organizers publish polls (gated by
// EventMembership role 'organizer'). Voting requires EventMembership and replaces
// the voter's prior vote atomically so a person counts exactly once.
import express from 'express';
import mongoose from 'mongoose';
import LivePoll from '../models/LivePoll.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a poll for the client, annotated for the signed-in user. Each option
// carries its own count, the share of the total it holds (rounded percent), and
// whether this user picked it; the poll carries the running total and open flag.
const livePollView = (p, me) => {
  const votes = p.votes || [];
  const total = votes.length;
  const myVote = votes.find((v) => String(v.user) === me);
  const myIndex = myVote ? myVote.optionIndex : null;
  const options = (p.options || []).map((label, i) => {
    const count = votes.filter((v) => v.optionIndex === i).length;
    return {
      index: i,
      label,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
      picked: myIndex === i
    };
  });
  return {
    id: String(p._id),
    question: p.question,
    open: !!p.open,
    options,
    totalVotes: total,
    myOptionIndex: myIndex,
    createdAt: p.createdAt
  };
};

// Is the signed-in user an organizer of this event?
const isLivePollOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=  — an event's polls, newest first, each annotated for the user.
// Reading member-generated poll results requires EventMembership.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its live polls.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view live polls' });
  }

  const polls = await LivePoll.find({ event }).sort({ createdAt: -1 });
  res.json(polls.map((p) => livePollView(p, me)));
});

// POST /  {event, question, options}  — publish a poll. Organizer only (gated via
// EventMembership role 'organizer').
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, question, options } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!question || !question.trim()) {
    return res.status(400).json({ message: 'Poll question required' });
  }
  const cleanOptions = Array.isArray(options)
    ? options.map((o) => String(o || '').trim()).filter((o) => o.length > 0)
    : [];
  if (cleanOptions.length < 2) {
    return res.status(400).json({ message: 'A poll needs at least 2 options' });
  }
  if (cleanOptions.length > 8) {
    return res.status(400).json({ message: 'A poll can have at most 8 options' });
  }

  // Authorization: only organizers of this event may publish polls.
  if (!(await isLivePollOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Only organizers can publish live polls' });
  }

  const poll = await LivePoll.create({
    event,
    author: req.user._id,
    question: question.trim(),
    options: cleanOptions,
    open: true,
    votes: []
  });

  res.json(livePollView(poll, me));
});

// POST /:id/vote  {optionIndex}  — record or replace the user's single vote while
// the poll is open. Requires EventMembership. The replace is done atomically:
// first pull any existing vote by this user, then push the new one only if the
// poll is still open, so concurrent votes can't leave two entries for one voter
// or slip past a close.
router.post('/:id/vote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid poll' });
  }
  const { optionIndex } = req.body || {};
  const idx = Number(optionIndex);
  if (!Number.isInteger(idx) || idx < 0) {
    return res.status(400).json({ message: 'Valid optionIndex required' });
  }

  const poll = await LivePoll.findById(req.params.id);
  if (!poll) return res.status(404).json({ message: 'Poll not found' });
  if (!poll.open) return res.status(409).json({ message: 'This poll is closed' });
  if (idx >= (poll.options || []).length) {
    return res.status(400).json({ message: 'optionIndex out of range' });
  }

  // Authorization: only attendees of the poll's event may vote.
  const member = await EventMembership.findOne({ user: req.user._id, event: poll.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote in live polls' });
  }

  // Clear any prior vote by this user (a no-op on first vote).
  await LivePoll.updateOne(
    { _id: poll._id },
    { $pull: { votes: { user: req.user._id } } }
  );

  // Record the new vote only while the poll is still open, evaluated server-side
  // in one operation so a concurrent close can't admit a stray vote.
  const updated = await LivePoll.findOneAndUpdate(
    { _id: poll._id, open: true },
    { $push: { votes: { user: req.user._id, optionIndex: idx } } },
    { new: true }
  );
  if (!updated) {
    return res.status(409).json({ message: 'This poll is closed' });
  }

  res.json(livePollView(updated, me));
});

export default router;
