// ===== CONVENE BACKEND: routes/connectionnotes.js =====
// Connection Notes — an attendee's private notes about people they've met at an
// event, complementing the networking features. Every note is owner-scoped: only
// the user who created it can list, search, update, or delete it (owner checks on
// every path prevent IDOR). List the signed-in user's notes for an event, with an
// optional `q` text search over the person's name (and company/tags), create a new
// note, edit a note's body or tags, or delete one. Tags are normalized to a clean
// array of short, non-empty strings.
import express from 'express';
import mongoose from 'mongoose';
import ConnectionNote from '../models/ConnectionNote.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Normalize an arbitrary `tags` input into a clean array of short strings.
const cleanTags = (tags) => {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const t of tags) {
    if (typeof t !== 'string') continue;
    const v = t.trim().slice(0, 40);
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out.slice(0, 12);
};

// Shape a note for the client, keyed by `id`.
const noteView = (n) => ({
  id: String(n._id),
  personName: n.personName,
  company: n.company || '',
  note: n.note || '',
  tags: n.tags || [],
  createdAt: n.createdAt,
  updatedAt: n.updatedAt
});

// GET /?event=&q=  — the signed-in user's notes for an event, newest first.
// `q` does a case-insensitive search over personName / company / tags.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event, q } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const filter = { user: me, event };
  if (q && String(q).trim()) {
    // Escape regex metacharacters so a user's query is treated literally.
    const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(safe, 'i');
    filter.$or = [{ personName: rx }, { company: rx }, { tags: rx }];
  }

  const notes = await ConnectionNote.find(filter).sort({ createdAt: -1 });
  res.json(notes.map(noteView));
});

// POST /  {event, personName, company, note, tags}  — create a note for the
// signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, personName, company, note, tags } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!personName || !personName.trim()) {
    return res.status(400).json({ message: 'Person name required' });
  }

  const created = await ConnectionNote.create({
    user: me,
    event,
    personName: personName.trim().slice(0, 120),
    company: (company || '').trim().slice(0, 160),
    note: (note || '').trim().slice(0, 1000),
    tags: cleanTags(tags)
  });
  res.json(noteView(created));
});

// PATCH /:id  {note, tags}  — update a note's body or tags. Owner only.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const found = await ConnectionNote.findById(req.params.id);
  if (!found) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only the owner may modify their note (prevents IDOR).
  if (String(found.user) !== me) {
    return res.status(403).json({ message: 'Not your note' });
  }

  const { note, tags } = req.body || {};
  if (note !== undefined) found.note = String(note).trim().slice(0, 1000);
  if (tags !== undefined) found.tags = cleanTags(tags);

  await found.save();
  res.json(noteView(found));
});

// DELETE /:id  — remove a note. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const found = await ConnectionNote.findById(req.params.id);
  if (!found) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only the owner may delete their note.
  if (String(found.user) !== me) {
    return res.status(403).json({ message: 'Not your note' });
  }

  await found.deleteOne();
  res.json({ ok: true, id: String(found._id) });
});

export default router;
