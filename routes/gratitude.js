// ===== CONVENE BACKEND: routes/gratitude.js =====
// Gratitude Wall — a public, in-event wall of short thank-yous and shout-outs to
// people, volunteers, and organizers. Attendees post a note addressed to a named
// recipient (optionally signed anonymously) and "heart" others' notes to amplify
// them. Each note comes back annotated for the signed-in user (its heart count,
// whether they've hearted it, and whether it's theirs). Hearting is a toggleable
// set, so it's idempotent per direction and counts each person exactly once.
// Because the wall is member-generated content, reading and writing both require
// EventMembership of the note's event; deleting a note is author-only.
import express from 'express';
import mongoose from 'mongoose';
import GratitudeNote from '../models/GratitudeNote.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a note for the client, annotated for the signed-in user. The author's
// name is withheld for anonymous notes (but `isMine` still works, since identity
// is resolved server-side).
const noteView = (n, me) => {
  const mine = String(n.author && (n.author._id || n.author)) === me;
  return {
    id: String(n._id),
    toName: n.toName,
    text: n.text,
    anonymous: !!n.anonymous,
    authorName: n.anonymous
      ? 'Anonymous'
      : (n.author && n.author.name ? n.author.name : 'Attendee'),
    heartCount: (n.hearts || []).length,
    hearted: (n.hearts || []).some((u) => String(u) === me),
    isMine: mine,
    createdAt: n.createdAt
  };
};

// GET /?event=  — an event's gratitude notes, newest first. Reading is gated on
// EventMembership because the wall is member-generated content.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its wall.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see the gratitude wall' });
  }

  const notes = await GratitudeNote.find({ event })
    .sort({ createdAt: -1 })
    .populate('author', 'name');
  res.json(notes.map((n) => noteView(n, me)));
});

// POST /  {event, toName, text, anonymous}  — post a thank-you. Attendees only.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, toName, text, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!toName || !toName.trim()) return res.status(400).json({ message: 'Recipient name required' });
  if (!text || !text.trim()) return res.status(400).json({ message: 'Note text required' });

  // Authorization: only attendees of the event may post to its wall.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to post a thank-you' });
  }

  const note = await GratitudeNote.create({
    event,
    author: req.user._id,
    anonymous: !!anonymous,
    toName: toName.trim(),
    text: text.trim(),
    hearts: []
  });

  res.json(noteView({ ...note.toObject(), author: req.user }, me));
});

// POST /:id/heart  — toggle your heart on a note (idempotent per direction).
router.post('/:id/heart', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const note = await GratitudeNote.findById(req.params.id);
  if (!note) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only attendees of the note's event may heart it.
  const member = await EventMembership.findOne({ user: req.user._id, event: note.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to heart a note' });
  }

  const already = note.hearts.some((u) => String(u) === me);
  if (already) {
    note.hearts = note.hearts.filter((u) => String(u) !== me);
  } else {
    note.hearts.push(req.user._id);
  }
  await note.save();
  await note.populate('author', 'name');
  res.json(noteView(note, me));
});

// DELETE /:id  — remove a note. Author only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const note = await GratitudeNote.findById(req.params.id);
  if (!note) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only the author may delete their note (prevents IDOR).
  if (String(note.author) !== me) {
    return res.status(403).json({ message: 'Not your note' });
  }

  await note.deleteOne();
  res.json({ ok: true, id: String(note._id) });
});

export default router;
