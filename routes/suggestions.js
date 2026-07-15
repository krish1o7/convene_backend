// ===== CONVENE BACKEND: routes/suggestions.js =====
// Suggestion Box — an open ideas board inside an event, distinct from structured
// surveys. Attendees post free-form ideas (optionally anonymously), tag them with
// a category, and upvote others' ideas to signal support. Each suggestion comes
// back annotated for the signed-in user (its upvote count, whether they've voted,
// and whether it's theirs). Upvoting is a toggleable set, so it's idempotent per
// direction and counts each person exactly once. Organizers advance a
// suggestion's status (open → planned/done/declined); the status change notifies
// the author so they know their idea was heard.
import express from 'express';
import mongoose from 'mongoose';
import Suggestion from '../models/Suggestion.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['program', 'venue', 'food', 'app', 'other'];
const STATUSES = ['open', 'planned', 'done', 'declined'];

// Shape a suggestion for the client, annotated for the signed-in user. The
// author's name is withheld for anonymous posts (but `isMine` still works, since
// identity is resolved server-side).
const suggestionView = (s, me) => {
  const mine = String(s.author && (s.author._id || s.author)) === me;
  return {
    id: String(s._id),
    text: s.text,
    category: s.category,
    status: s.status,
    anonymous: !!s.anonymous,
    authorName: s.anonymous
      ? 'Anonymous'
      : (s.author && s.author.name ? s.author.name : 'Attendee'),
    upvoteCount: (s.upvotes || []).length,
    voted: (s.upvotes || []).some((u) => String(u) === me),
    isMine: mine,
    createdAt: s.createdAt
  };
};

// Is the signed-in user an organizer of this event?
const isOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=  — an event's suggestions, most-upvoted first (ties broken by
// newest).
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const suggestions = await Suggestion.find({ event })
    .sort({ createdAt: -1 })
    .populate('author', 'name');

  const shaped = suggestions
    .map((s) => suggestionView(s, me))
    .sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, text, category, anonymous}  — post an idea. The author
// auto-upvotes their own idea so the card reflects their support.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, text, category, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Suggestion text required' });

  // Authorization: only attendees of the event may post suggestions.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to post a suggestion' });
  }

  const safeCategory = CATEGORIES.includes(category) ? category : 'other';

  const suggestion = await Suggestion.create({
    event,
    author: req.user._id,
    anonymous: !!anonymous,
    text: text.trim(),
    category: safeCategory,
    upvotes: [req.user._id],
    status: 'open'
  });

  res.json(suggestionView({ ...suggestion.toObject(), author: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction).
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid suggestion' });
  }
  const suggestion = await Suggestion.findById(req.params.id);
  if (!suggestion) return res.status(404).json({ message: 'Suggestion not found' });

  // Authorization: only attendees of the suggestion's event may upvote it.
  const member = await EventMembership.findOne({ user: req.user._id, event: suggestion.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on suggestions' });
  }

  const already = suggestion.upvotes.some((u) => String(u) === me);
  if (already) {
    suggestion.upvotes = suggestion.upvotes.filter((u) => String(u) !== me);
  } else {
    suggestion.upvotes.push(req.user._id);
  }
  await suggestion.save();
  await suggestion.populate('author', 'name');
  res.json(suggestionView(suggestion, me));
});

// PATCH /:id  {status}  — advance a suggestion's status. Organizer only (gated
// via EventMembership role 'organizer'). The author is notified so they know
// their idea was acted on.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid suggestion' });
  }
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Valid status required' });
  }

  const suggestion = await Suggestion.findById(req.params.id);
  if (!suggestion) return res.status(404).json({ message: 'Suggestion not found' });

  // Authorization: only organizers of this event may change status.
  if (!(await isOrganizer(req.user._id, suggestion.event))) {
    return res.status(403).json({ message: 'Only organizers can update status' });
  }

  const changed = suggestion.status !== status;
  suggestion.status = status;
  await suggestion.save();
  await suggestion.populate('author', 'name');

  // Notify the author when an organizer moves their idea forward (not for
  // self-updates, e.g. an organizer triaging their own suggestion).
  if (changed && String(suggestion.author._id || suggestion.author) !== me) {
    await createNotification(String(suggestion.author._id || suggestion.author), {
      eventId: String(suggestion.event),
      title: `Your suggestion was marked ${status}`,
      body: suggestion.text,
      category: 'community',
      sourceType: 'suggestion',
      sourceId: String(suggestion._id)
    });
  }

  res.json(suggestionView(suggestion, me));
});

export default router;
