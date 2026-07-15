// ===== CONVENE BACKEND: routes/greenroom.js =====
// Green Room — a speaker-prep hub for an event. Returns a static prep checklist
// (arrive early, test the AV, watch the clock) that every attendee can read, plus
// the signed-in user's own speaking slots: those whose `speakerName` matches the
// user's display name, projected and keyed by `id`. A speaker toggles
// `slidesUploaded` on one of their own slots as they get ready — a write that's
// gated on event membership AND owner-scoped (the slot's speakerName must match
// the caller's name), so you can never flip someone else's slide status.
import express from 'express';
import mongoose from 'mongoose';
import SpeakerSlot from '../models/SpeakerSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The static prep checklist surfaced to every speaker. Stable ids (no random
// values) so the client can key rows and track them across reloads.
const PREP_CHECKLIST = [
  {
    id: 'arrive-early',
    title: 'Arrive 15 minutes early',
    detail: 'Find your room ahead of time and introduce yourself to the session chair.'
  },
  {
    id: 'test-av',
    title: 'Test the AV',
    detail: 'Plug in, mirror your display, and check the mic and clicker before the room fills.'
  },
  {
    id: 'load-slides',
    title: 'Load your slides',
    detail: 'Upload your deck in advance and keep a backup on a USB drive and in the cloud.'
  },
  {
    id: 'watch-the-clock',
    title: 'Watch the clock',
    detail: 'Know your time limit, leave room for questions, and keep an eye on the timer.'
  },
  {
    id: 'have-water',
    title: 'Have water on hand',
    detail: 'Keep a bottle nearby and take a breath before you begin.'
  }
];

// Shape a speaking slot for the client, keyed by `id`.
const slotView = (s) => ({
  id: String(s._id),
  speakerName: s.speakerName,
  sessionTitle: s.sessionTitle,
  room: s.room || '',
  startTime: s.startTime,
  durationMin: s.durationMin,
  slidesUploaded: s.slidesUploaded,
  createdAt: s.createdAt
});

// Case-insensitive exact match of a speaker name against the user's display name.
const nameMatcher = (name) =>
  new RegExp(`^${String(name).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

// GET /?event=  — the prep checklist plus the signed-in user's own speaking
// slots for the event (matched by speaker name), soonest first.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const myName = (req.user.name || '').trim();
  let slots = [];
  if (myName) {
    slots = await SpeakerSlot.find({ event, speakerName: nameMatcher(myName) })
      .sort({ startTime: 1 });
  }
  res.json({
    checklist: PREP_CHECKLIST,
    speakerName: myName,
    slots: slots.map(slotView)
  });
});

// POST /:id/slides  — toggle slidesUploaded for one of the user's own slots.
// Requires event membership AND that the slot's speakerName matches the caller's
// name (owner-scoped), so a presenter can only flip their own slide status.
router.post('/:id/slides', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const slot = await SpeakerSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only members of the slot's event may use the Green Room.
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use the Green Room' });
  }

  // Owner check: the slot must belong to this speaker (name match), so nobody can
  // toggle another presenter's slide status.
  const myName = (req.user.name || '').trim();
  if (!myName || !nameMatcher(myName).test(slot.speakerName)) {
    return res.status(403).json({ message: 'Not your speaking slot' });
  }

  slot.slidesUploaded = !slot.slidesUploaded;
  await slot.save();
  res.json(slotView(slot));
});

export default router;
