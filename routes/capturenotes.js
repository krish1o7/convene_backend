// ===== CONVENE BACKEND: routes/capturenotes.js =====
// Capture Notes — a quick-capture scratchpad for fleeting thoughts during an
// event, distinct from session-tied notes. Each note is owner-private: only the
// user who captured it can list, edit, pin, or delete it. List the signed-in
// user's notes for an event (pinned first, then newest), capture a new note,
// edit its text or toggle its pin, or delete it. All writes are owner-scoped and
// performed atomically so a note can never be mutated by anyone but its author.
import express from 'express';
import mongoose from 'mongoose';
import CaptureNote from '../models/CaptureNote.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a capture note for the client, keyed by `id`.
const captureNoteView = (n) => ({
  id: String(n._id),
  text: n.text,
  pinned: !!n.pinned,
  createdAt: n.createdAt
});

// GET /?event=  — the signed-in user's notes for an event, pinned first then
// newest. Owner-private: scoped to req.user, so only the author's notes return.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const notes = await CaptureNote.find({ user: me, event })
    .sort({ pinned: -1, createdAt: -1 });
  res.json(notes.map(captureNoteView));
});

// POST /  {event, text}  — capture a new note for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, text } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Note text required' });

  const note = await CaptureNote.create({
    user: me,
    event,
    text: text.trim(),
    pinned: false
  });
  res.json(captureNoteView(note));
});

// PATCH /:id  {text, pinned}  — edit a note's text or toggle its pin. Owner only.
// The owner check is folded into the atomic findOneAndUpdate filter so a note can
// never be mutated by anyone but its author (prevents IDOR).
router.patch('/:id', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const { text, pinned } = req.body || {};

  const update = {};
  if (text !== undefined) {
    if (!text || !text.trim()) return res.status(400).json({ message: 'Note text required' });
    update.text = text.trim();
  }
  if (pinned !== undefined) update.pinned = !!pinned;
  if (Object.keys(update).length === 0) {
    return res.status(400).json({ message: 'Nothing to update' });
  }

  // Atomic owner-scoped write: the filter pins the note to this user.
  const note = await CaptureNote.findOneAndUpdate(
    { _id: req.params.id, user: me },
    { $set: update },
    { new: true }
  );
  if (!note) return res.status(404).json({ message: 'Note not found' });

  res.json(captureNoteView(note));
});

// DELETE /:id  — remove a note. Owner only (the filter scopes to this user).
router.delete('/:id', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const note = await CaptureNote.findOneAndDelete({ _id: req.params.id, user: me });
  if (!note) return res.status(404).json({ message: 'Note not found' });

  res.json({ ok: true, id: String(note._id) });
});

export default router;
