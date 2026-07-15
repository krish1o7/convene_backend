// ===== CONVENE BACKEND: routes/quotewall.js =====
// Quote Wall — memorable quotes and soundbites captured from talks at an event.
// Attendees post a quote (attributed to a speaker and session) and upvote others'
// quotes to surface the best ones. Each quote comes back annotated for the
// signed-in user (its upvote count, whether they've voted, and whether it's
// theirs). Upvoting is a toggleable set, so it's idempotent per direction and
// counts each person exactly once. Reading and writing member-generated quotes
// both require event membership; only the original author may delete a quote.
import express from 'express';
import mongoose from 'mongoose';
import SessionQuote from '../models/SessionQuote.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a quote for the client, annotated for the signed-in user.
const quoteView = (q, me) => {
  const mine = String(q.author && (q.author._id || q.author)) === me;
  return {
    id: String(q._id),
    sessionTitle: q.sessionTitle,
    speakerName: q.speakerName,
    quote: q.quote,
    authorName: q.author && q.author.name ? q.author.name : 'Attendee',
    upvoteCount: (q.upvotes || []).length,
    voted: (q.upvotes || []).some((u) => String(u) === me),
    isMine: mine,
    createdAt: q.createdAt
  };
};

// GET /?event=  — an event's quotes, most-upvoted first (ties broken by newest).
// Reading member-generated content requires event membership.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its quote wall.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the quote wall' });
  }

  const quotes = await SessionQuote.find({ event })
    .sort({ createdAt: -1 })
    .populate('author', 'name');

  const shaped = quotes
    .map((q) => quoteView(q, me))
    .sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, sessionTitle, speakerName, quote}  — post a quote. The author
// auto-upvotes their own quote so the card reflects their support.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, sessionTitle, speakerName, quote } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!quote || !quote.trim()) return res.status(400).json({ message: 'Quote text required' });
  if (!speakerName || !speakerName.trim()) {
    return res.status(400).json({ message: 'Speaker name required' });
  }
  if (!sessionTitle || !sessionTitle.trim()) {
    return res.status(400).json({ message: 'Session title required' });
  }

  // Authorization: only attendees of the event may post quotes.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to post a quote' });
  }

  const created = await SessionQuote.create({
    event,
    author: req.user._id,
    sessionTitle: sessionTitle.trim(),
    speakerName: speakerName.trim(),
    quote: quote.trim(),
    upvotes: [req.user._id]
  });

  res.json(quoteView({ ...created.toObject(), author: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction).
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid quote' });
  }
  const quote = await SessionQuote.findById(req.params.id);
  if (!quote) return res.status(404).json({ message: 'Quote not found' });

  // Authorization: only attendees of the quote's event may upvote it.
  const member = await EventMembership.findOne({ user: req.user._id, event: quote.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on quotes' });
  }

  const already = quote.upvotes.some((u) => String(u) === me);
  if (already) {
    quote.upvotes = quote.upvotes.filter((u) => String(u) !== me);
  } else {
    quote.upvotes.push(req.user._id);
  }
  await quote.save();
  await quote.populate('author', 'name');
  res.json(quoteView(quote, me));
});

// DELETE /:id  — remove a quote. Author only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid quote' });
  }
  const quote = await SessionQuote.findById(req.params.id);
  if (!quote) return res.status(404).json({ message: 'Quote not found' });

  // Authorization: only the author may delete their quote (prevents IDOR).
  if (String(quote.author) !== me) {
    return res.status(403).json({ message: 'Not your quote' });
  }

  await quote.deleteOne();
  res.json({ ok: true, id: String(quote._id) });
});

export default router;
