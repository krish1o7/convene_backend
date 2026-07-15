// ===== CONVENE BACKEND: routes/bookmarks.js =====
// Bookmarks & Highlights: a personal, cross-cutting "saved items" drawer. The user
// can star sessions, people, sponsors, papers, or posters and attach a note. Items
// are keyed by (itemType, itemId) so a re-save is idempotent (upsert), and the list
// is always scoped to the requesting user + a given event.
import express from 'express';
import Bookmark from '../models/Bookmark.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const ITEM_TYPES = ['session', 'person', 'sponsor', 'paper', 'poster'];

function project(b) {
  return {
    _id: String(b._id),
    event: String(b.event),
    itemType: b.itemType,
    itemId: b.itemId,
    title: b.title || '',
    note: b.note || '',
    createdAt: b.createdAt,
    updatedAt: b.updatedAt
  };
}

// GET /?event= — my bookmarks for an event, newest first.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event is required' });
  const items = await Bookmark.find({ user: req.user._id, event }).sort({ createdAt: -1 });
  res.json(items.map(project));
});

// POST / {event,itemType,itemId,title,note} — create (or update) a bookmark.
router.post('/', async (req, res) => {
  const { event, itemType, itemId, title = '', note = '' } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!ITEM_TYPES.includes(itemType)) {
    return res.status(400).json({ message: `itemType must be one of: ${ITEM_TYPES.join(', ')}` });
  }
  if (!itemId || !String(itemId).trim()) return res.status(400).json({ message: 'itemId is required' });

  const bookmark = await Bookmark.findOneAndUpdate(
    { user: req.user._id, event, itemType, itemId: String(itemId).trim() },
    { $set: { title: String(title).trim(), note: String(note) } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.status(201).json(project(bookmark));
});

// PUT /:id {note} — edit the note on one of my bookmarks.
router.put('/:id', async (req, res) => {
  const { note = '' } = req.body || {};
  const bookmark = await Bookmark.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: { note: String(note) } },
    { new: true }
  );
  if (!bookmark) return res.status(404).json({ message: 'Bookmark not found' });
  res.json(project(bookmark));
});

// DELETE /:id — remove one of my bookmarks.
router.delete('/:id', async (req, res) => {
  const result = await Bookmark.deleteOne({ _id: req.params.id, user: req.user._id });
  if (result.deletedCount === 0) return res.status(404).json({ message: 'Bookmark not found' });
  res.json({ ok: true });
});

export default router;
