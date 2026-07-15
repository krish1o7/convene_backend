// ===== CONVENE BACKEND: routes/interviews.js =====
// Interview Scheduler — attendees browse interview / chat slots offered by
// recruiters from an event's opportunity board and book one. Each slot is
// annotated for the signed-in user with whether it's still available and whether
// the booking is theirs. Booking is a single atomic guard (claim the slot only
// while `bookedBy` is null), so two concurrent attendees can never both win the
// same slot; cancelling only ever releases your own booking. Reading and booking
// both require membership of the slot's event, since these are member-generated,
// event-scoped opportunities.
import express from 'express';
import mongoose from 'mongoose';
import InterviewSlot from '../models/InterviewSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a slot for the client, annotated for the signed-in user.
const slotView = (s, me) => {
  const bookedById = s.bookedBy ? String(s.bookedBy) : null;
  return {
    id: String(s._id),
    recruiterName: s.recruiterName,
    company: s.company,
    role: s.role,
    startTime: s.startTime,
    durationMin: s.durationMin,
    note: s.note || '',
    available: bookedById === null,
    mineFlag: bookedById !== null && bookedById === me,
    createdAt: s.createdAt
  };
};

// GET /?event=  — interview slots for an event, soonest first. Returns upcoming
// slots; if none are upcoming, falls back to the earliest slots so the board is
// never empty during a demo. Requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its interview slots.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view interview slots' });
  }

  const upcoming = await InterviewSlot.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });
  // Date fallback: nothing upcoming (e.g. seeded dates aren't "today") — surface
  // the earliest slots so the scheduler isn't empty.
  const slots = upcoming.length
    ? upcoming
    : await InterviewSlot.find({ event }).sort({ startTime: 1 });
  res.json(slots.map((s) => slotView(s, me)));
});

// POST /:id/book  — claim a slot. Succeeds only if the slot is currently
// unbooked, enforced as a single atomic findOneAndUpdate so concurrent bookings
// can't both win. Requires membership of the slot's event.
router.post('/:id/book', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const slot = await InterviewSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only attendees of the slot's event may book it (prevents
  // claiming slots across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to book interview slots' });
  }

  // Book atomically: claim the slot only if it is still unbooked, evaluated
  // server-side in one operation. This closes the TOCTOU race where two
  // concurrent bookings could both pass a separate "is it free?" check.
  const booked = await InterviewSlot.findOneAndUpdate(
    { _id: slot._id, bookedBy: null },
    { $set: { bookedBy: req.user._id } },
    { new: true }
  );
  if (!booked) {
    return res.status(409).json({ message: 'This slot was just taken' });
  }
  res.json(slotView(booked, me));
});

// POST /:id/cancel  — release a slot you hold. Only ever cancels your own
// booking (the atomic guard matches on bookedBy === me).
router.post('/:id/cancel', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const slot = await InterviewSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only attendees of the slot's event may touch it.
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to manage interview slots' });
  }

  // Cancel atomically and only if the booking is mine — never releases someone
  // else's slot.
  const cancelled = await InterviewSlot.findOneAndUpdate(
    { _id: slot._id, bookedBy: req.user._id },
    { $set: { bookedBy: null } },
    { new: true }
  );
  if (!cancelled) {
    return res.status(403).json({ message: 'Not your booking' });
  }
  res.json(slotView(cancelled, me));
});

export default router;
