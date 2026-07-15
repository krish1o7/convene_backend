// ===== CONVENE BACKEND: routes/readinglist.js =====
// Reading List — a "papers to read later" queue an attendee keeps across an
// event's program. Every item is owner-scoped: only the user who queued it can
// read, update, or delete it. List the signed-in user's items for an event
// (unread first, then read, oldest-first within each group), queue a new paper,
// flip its read flag, or remove it. The queue is intentionally private, so there
// is no membership/organizer gating — just strict owner checks to prevent IDOR.
import express from 'express';
import mongoose from 'mongoose';
import ReadingListItem from '../models/ReadingListItem.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a reading-list item for the client, keyed by `id`.
const itemView = (it) => ({
  id: String(it._id),
  title: it.title,
  authors: it.authors || '',
  sessionRef: it.sessionRef || '',
  read: it.read,
  addedAt: it.addedAt || it.createdAt
});

// GET /?event=  — the signed-in user's items for an event. Unread first, then
// read; oldest-first within each group so the queue reads top-to-bottom.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const items = await ReadingListItem.find({ user: me, event })
    .sort({ read: 1, addedAt: 1 });
  res.json(items.map(itemView));
});

// POST /  {event, title, authors, sessionRef}  — queue a new paper for the
// signed-in user. The (user, event, title) pair is unique-ish, so re-adding a
// paper already in the queue is a no-op that returns the existing item.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, title, authors, sessionRef } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Paper title required' });

  const trimmedTitle = title.trim();

  // Idempotent add: if this paper is already queued for this user+event, return
  // the existing item rather than creating a duplicate (the unique index would
  // otherwise reject it).
  const existing = await ReadingListItem.findOne({ user: me, event, title: trimmedTitle });
  if (existing) return res.json(itemView(existing));

  const item = await ReadingListItem.create({
    user: me,
    event,
    title: trimmedTitle,
    authors: (authors || '').trim(),
    sessionRef: (sessionRef || '').trim(),
    read: false,
    addedAt: new Date()
  });
  res.json(itemView(item));
});

// PATCH /:id  {read}  — flip an item's read flag. Owner only.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid item' });
  }
  const item = await ReadingListItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Item not found' });

  // Authorization: only the owner may modify their reading-list item (prevents IDOR).
  if (String(item.user) !== me) {
    return res.status(403).json({ message: 'Not your item' });
  }

  const { read } = req.body || {};
  if (read !== undefined) item.read = !!read;

  await item.save();
  res.json(itemView(item));
});

// DELETE /:id  — remove an item from the queue. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid item' });
  }
  const item = await ReadingListItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Item not found' });

  // Authorization: only the owner may delete their reading-list item.
  if (String(item.user) !== me) {
    return res.status(403).json({ message: 'Not your item' });
  }

  await item.deleteOne();
  res.json({ ok: true, id: String(item._id) });
});

export default router;
