// ===== CONVENE BACKEND: routes/announcements.js =====
// Event-wide organizer announcements. The feed sorts pinned-first then
// newest-first so the live logistics ("Room 2 moved", "keynote delayed") always
// surface above the backlog. Posting is kept simple: create the record (no
// per-user notification fanout).
import express from 'express';
import Announcement from '../models/Announcement.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Helper: project an announcement into the client shape, with `mine` computed
// for the signed-in user and the author's display name surfaced.
function shape(doc, userId) {
  const author = doc.author && typeof doc.author === 'object' ? doc.author : null;
  return {
    _id: doc._id,
    event: doc.event,
    title: doc.title,
    body: doc.body,
    pinned: doc.pinned,
    authorName: author ? author.name : '',
    mine: author ? String(author._id) === String(userId) : false,
    createdAt: doc.createdAt
  };
}

// List announcements for an event: pinned first, then newest first.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const announcements = await Announcement.find(filter)
    .populate('author', 'name')
    .sort({ pinned: -1, createdAt: -1 });
  res.json(announcements.map((a) => shape(a, req.user._id)));
});

// Post a new announcement (organizer action).
router.post('/', async (req, res) => {
  const { event, title, body = '', pinned = false } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!title || !title.trim()) return res.status(400).json({ message: 'title is required' });

  let created = await Announcement.create({
    event,
    author: req.user._id,
    title: title.trim(),
    body,
    pinned: !!pinned
  });
  created = await created.populate('author', 'name');
  res.status(201).json(shape(created, req.user._id));
});

export default router;
