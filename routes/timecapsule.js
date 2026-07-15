// ===== CONVENE BACKEND: routes/timecapsule.js =====
// Time Capsule — an attendee writes a private note to their future self, sealed
// until a chosen delivery date (often after the conference). Every note is
// owner-scoped: only the author may list, create, or delete it, so this is a
// reflective, private space rather than shared/member-generated content. The
// list annotates each note with a computed `unlocked` flag (now >= deliverAfter)
// so the client knows whether to reveal the text or keep it sealed behind a lock.
import express from 'express';
import mongoose from 'mongoose';
import TimeCapsuleNote from '../models/TimeCapsuleNote.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a note for the client, keyed by `id` and annotated with `unlocked`.
const noteView = (n) => {
  const unlocked = Date.now() >= new Date(n.deliverAfter).getTime();
  return {
    id: String(n._id),
    // Keep sealed notes private even from the owner's own client cache: only
    // send the text once the note has actually unlocked.
    text: unlocked ? n.text : '',
    deliverAfter: n.deliverAfter,
    delivered: n.delivered,
    unlocked,
    createdAt: n.createdAt
  };
};

// GET /?event=  — the signed-in user's capsule notes for an event, soonest to
// unlock first, each with a computed `unlocked` flag.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const notes = await TimeCapsuleNote.find({ user: me, event }).sort({ deliverAfter: 1 });
  res.json(notes.map(noteView));
});

// POST /  {event, text, deliverAfter}  — seal a new note for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, text, deliverAfter } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) {
    return res.status(400).json({ message: 'Note text required' });
  }
  const when = new Date(deliverAfter);
  if (!deliverAfter || isNaN(when.getTime())) {
    return res.status(400).json({ message: 'Valid deliverAfter date required' });
  }

  const note = await TimeCapsuleNote.create({
    user: me,
    event,
    text: text.trim(),
    deliverAfter: when,
    delivered: false
  });
  res.json(noteView(note));
});

// DELETE /:id  — remove a capsule note. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const note = await TimeCapsuleNote.findById(req.params.id);
  if (!note) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only the owner may delete their note (prevents IDOR).
  if (String(note.user) !== me) {
    return res.status(403).json({ message: 'Not your note' });
  }

  await note.deleteOne();
  res.json({ ok: true, id: String(note._id) });
});

export default router;
