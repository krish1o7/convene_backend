// ===== CONVENE BACKEND: routes/officehours.js =====
// Speaker office hours: hosts publish bookable 1:1 windows for an event, and any
// attendee can claim an open slot or release one they booked. The list a viewer
// sees is the union of every still-open slot plus the slots they personally
// booked — so a booked-by-someone-else slot drops out of view, but the viewer's
// own bookings stay visible. Each slot is annotated with `booked`/`mine` so the
// client can pick the right call-to-action without a second lookup. Booking a
// slot notifies its host that someone has claimed their time.
import express from 'express';
import mongoose from 'mongoose';
import OfficeHourSlot from '../models/OfficeHourSlot.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a slot for the client, annotated for the signed-in user. Returned as an
// explicit projection, so it serialises with `id` (not `_id`).
const slotView = (s, me) => {
  const bookedById = s.bookedBy ? String(s.bookedBy) : null;
  return {
    id: String(s._id),
    hostName: s.hostName || 'Speaker',
    topic: s.topic || '',
    startTime: s.startTime,
    durationMin: s.durationMin,
    booked: !!bookedById,
    mine: bookedById !== null && bookedById === me
  };
};

// GET /?event=  — every open slot for the event, plus any slot this viewer has
// already booked, ordered by start time so the soonest windows surface first.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const slots = await OfficeHourSlot.find({
    event,
    $or: [{ bookedBy: null }, { bookedBy: req.user._id }]
  }).sort({ startTime: 1 });

  res.json(slots.map((s) => slotView(s, me)));
});

// POST /  {event, topic, startTime, durationMin}  — a host opens a slot. The
// host's name is captured from the authenticated user so the list can attribute
// the slot without populating on every read.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, topic, startTime, durationMin } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!startTime || isNaN(new Date(startTime).getTime())) {
    return res.status(400).json({ message: 'Valid startTime required' });
  }

  const minutes = Number(durationMin);
  const slot = await OfficeHourSlot.create({
    event,
    host: req.user._id,
    hostName: req.user.name || 'Speaker',
    topic: (topic || '').trim(),
    startTime: new Date(startTime),
    durationMin: Number.isFinite(minutes) && minutes > 0 ? minutes : 15,
    bookedBy: null
  });

  res.status(201).json(slotView(slot, me));
});

// POST /:id/book  — an attendee claims an open slot. A host can't book their own
// slot, and a slot already taken by someone else can't be re-booked.
router.post('/:id/book', async (req, res) => {
  const me = String(req.user._id);
  const slot = await OfficeHourSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });
  if (String(slot.host) === me) {
    return res.status(400).json({ message: 'You cannot book your own slot' });
  }
  if (slot.bookedBy) {
    if (String(slot.bookedBy) === me) return res.json(slotView(slot, me));
    return res.status(409).json({ message: 'This slot is already booked' });
  }

  slot.bookedBy = req.user._id;
  await slot.save();

  // Let the host know their time was claimed.
  await createNotification(slot.host, {
    eventId: slot.event,
    title: 'Office hours booked',
    body: `${req.user.name || 'An attendee'} booked your office-hours slot${slot.topic ? ` on "${slot.topic}"` : ''}.`,
    category: 'networking',
    sourceType: 'officeHourSlot',
    sourceId: String(slot._id)
  });

  res.json(slotView(slot, me));
});

// POST /:id/cancel  — the attendee who booked a slot releases it, returning it to
// the open pool.
router.post('/:id/cancel', async (req, res) => {
  const me = String(req.user._id);
  const slot = await OfficeHourSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });
  if (!slot.bookedBy || String(slot.bookedBy) !== me) {
    return res.status(403).json({ message: 'You can only cancel a slot you booked' });
  }

  slot.bookedBy = null;
  await slot.save();
  res.json(slotView(slot, me));
});

export default router;
