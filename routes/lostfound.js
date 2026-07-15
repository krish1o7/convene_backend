// ===== CONVENE BACKEND: routes/lostfound.js =====
// The event lost-and-found board: an event-scoped, kind-filterable list of
// lost/found items that any attendee can post and that only the reporter can
// resolve. The reporter's name is resolved server-side for attribution, and
// `mine` flags the viewer's own entries so the client can offer the resolve
// affordance. Items are returned newest-first with open entries ahead of
// resolved ones.
import express from 'express';
import mongoose from 'mongoose';
import LostItem from '../models/LostItem.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['lost', 'found'];

// Shape an item for the client, annotated for the signed-in user.
const itemView = (it, me) => ({
  id: String(it._id),
  kind: it.kind,
  title: it.title,
  description: it.description || '',
  location: it.location || '',
  status: it.status,
  reporterName: it.reporter && it.reporter.name ? it.reporter.name : 'Attendee',
  mine: it.reporter && String(it.reporter._id || it.reporter) === me,
  createdAt: it.createdAt
});

// GET /?event=&kind=  — items for an event, optionally narrowed to a single
// kind. Open items surface ahead of resolved ones, each group newest-first.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, kind } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const filter = { event };
  if (kind && KINDS.includes(kind)) filter.kind = kind;

  const items = await LostItem.find(filter)
    .sort({ status: 1, createdAt: -1 })
    .populate('reporter', 'name');

  res.json(items.map((it) => itemView(it, me)));
});

// POST /  {event, kind, title, description, location}  — report a lost or found
// item. Defaults keep partial reports valid; an unknown kind falls back to
// 'lost' via the model enum default.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, kind, title, description, location } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Title required' });
  }

  const item = await LostItem.create({
    event,
    reporter: req.user._id,
    kind: KINDS.includes(kind) ? kind : 'lost',
    title: title.trim(),
    description: (description || '').trim(),
    location: (location || '').trim(),
    status: 'open'
  });

  await item.populate('reporter', 'name');
  res.status(201).json(itemView(item, me));
});

// POST /:id/resolve  — only the original reporter may close out an entry once
// the item has been reunited with its owner.
router.post('/:id/resolve', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid item id' });
  }
  const item = await LostItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Item not found' });
  if (String(item.reporter) !== me) {
    return res.status(403).json({ message: 'Only the reporter can resolve this item' });
  }
  item.status = 'resolved';
  await item.save();
  await item.populate('reporter', 'name');
  res.json(itemView(item, me));
});

export default router;
