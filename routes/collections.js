// ===== CONVENE BACKEND: routes/collections.js =====
// Bookmark Collections — a user's private, named folders for organizing the
// sessions they've saved for an event. Each collection is owner-scoped: only the
// user who created it can read, fill, or delete it. List the signed-in user's
// collections for an event (each annotated with its session count and the
// resolved session titles), create a folder, toggle a session in/out of a folder,
// or delete a folder.
import express from 'express';
import mongoose from 'mongoose';
import Collection from '../models/Collection.js';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const COLORS = ['primary', 'secondary', 'accent', 'danger'];

// Shape a collection for the client, keyed by `id`. `sessionIds` is projected as
// plain id strings; `sessionTitles` is the resolved titles (in stored order) so
// the folder Card can preview its contents without a second round trip.
const collectionView = (c, titlesById) => {
  const ids = (c.sessionIds || []).map((s) => String(s));
  return {
    id: String(c._id),
    name: c.name,
    color: c.color,
    sessionIds: ids,
    sessionCount: ids.length,
    sessionTitles: titlesById ? ids.map((id) => titlesById[id]).filter(Boolean) : [],
    createdAt: c.createdAt
  };
};

// Resolve a map of { sessionId -> title } for the given collections, scoped to
// the event so a stale id can never leak another event's title.
const resolveTitles = async (collections, event) => {
  const ids = new Set();
  for (const c of collections) {
    for (const s of c.sessionIds || []) ids.add(String(s));
  }
  if (ids.size === 0) return {};
  const sessions = await Session.find({ _id: { $in: [...ids] }, event }).select('title');
  const map = {};
  for (const s of sessions) map[String(s._id)] = s.title;
  return map;
};

// GET /?event=  — the signed-in user's collections for an event, newest first,
// each with its session count and resolved session titles.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const collections = await Collection.find({ user: me, event }).sort({ createdAt: -1 });
  const titlesById = await resolveTitles(collections, event);
  res.json(collections.map((c) => collectionView(c, titlesById)));
});

// POST /  {event, name, color}  — create a new (empty) collection for the
// signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, name, color } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!name || !name.trim()) return res.status(400).json({ message: 'Collection name required' });

  const safeColor = COLORS.includes(color) ? color : 'primary';

  const collection = await Collection.create({
    user: me,
    event,
    name: name.trim(),
    color: safeColor,
    sessionIds: []
  });
  res.json(collectionView(collection, {}));
});

// POST /:id/toggle  {sessionId}  — add or remove a session from a collection
// (idempotent per direction). Owner only, and the session must belong to the same
// event as the collection so a folder can't be stuffed with another event's
// sessions.
router.post('/:id/toggle', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid collection' });
  }
  const { sessionId } = req.body || {};
  if (!sessionId || !mongoose.isValidObjectId(sessionId)) {
    return res.status(400).json({ message: 'Valid sessionId required' });
  }

  const collection = await Collection.findById(req.params.id);
  if (!collection) return res.status(404).json({ message: 'Collection not found' });

  // Authorization: only the owner may modify their collection (prevents IDOR).
  if (String(collection.user) !== me) {
    return res.status(403).json({ message: 'Not your collection' });
  }

  const already = (collection.sessionIds || []).some((s) => String(s) === String(sessionId));
  if (already) {
    collection.sessionIds = collection.sessionIds.filter((s) => String(s) !== String(sessionId));
  } else {
    // Validate the session exists and belongs to this collection's event before
    // filing it in — no cross-event manipulation.
    const session = await Session.findOne({ _id: sessionId, event: collection.event }).select('_id');
    if (!session) return res.status(404).json({ message: 'Session not found for this event' });
    collection.sessionIds.push(session._id);
  }
  await collection.save();

  const titlesById = await resolveTitles([collection], collection.event);
  res.json(collectionView(collection, titlesById));
});

// DELETE /:id  — remove a collection. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid collection' });
  }
  const collection = await Collection.findById(req.params.id);
  if (!collection) return res.status(404).json({ message: 'Collection not found' });

  // Authorization: only the owner may delete their collection.
  if (String(collection.user) !== me) {
    return res.status(403).json({ message: 'Not your collection' });
  }

  await collection.deleteOne();
  res.json({ ok: true, id: String(collection._id) });
});

export default router;
