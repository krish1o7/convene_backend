// ===== CONVENE BACKEND: routes/wellness.js =====
// Wellness & Quiet Rooms — attendees browse upcoming wellness slots for an event
// (silent quiet rooms, guided meditation, yoga, nursing rooms) and book a spot.
// Each slot is annotated for the signed-in user with how many spots are taken,
// how many are left, and whether they've booked it. Booking is a toggle and is
// idempotent per direction; the route enforces capacity so a full slot can't be
// over-booked (you can always release a spot you already hold).
import express from 'express';
import mongoose from 'mongoose';
import WellnessSlot from '../models/WellnessSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a slot for the client, annotated for the signed-in user.
const slotView = (s, me) => {
  const bookedCount = (s.bookedBy || []).length;
  return {
    id: String(s._id),
    kind: s.kind,
    title: s.title,
    room: s.room || '',
    startTime: s.startTime,
    durationMin: s.durationMin,
    capacity: s.capacity,
    bookedCount,
    spotsLeft: Math.max(0, s.capacity - bookedCount),
    booked: (s.bookedBy || []).some((u) => String(u) === me),
    createdAt: s.createdAt
  };
};

// GET /?event=  — upcoming wellness slots for an event, soonest first, each with
// its booked count, spots left, and whether I've booked it.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const slots = await WellnessSlot.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });
  res.json(slots.map((s) => slotView(s, me)));
});

// POST /:id/book  — toggle booking a slot (idempotent per direction). Booking is
// rejected if the slot is full; releasing a spot you already hold always works.
router.post('/:id/book', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const slot = await WellnessSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only attendees of the slot's event may book it (prevents
  // booking — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to book wellness slots' });
  }

  const already = slot.bookedBy.some((u) => String(u) === me);
  if (already) {
    // Cancel the booking.
    const updated = await WellnessSlot.findByIdAndUpdate(
      slot._id,
      { $pull: { bookedBy: req.user._id } },
      { new: true }
    );
    return res.json(slotView(updated, me));
  }

  // Book atomically: only add the user if they are not already booked AND the slot
  // is below capacity, evaluated server-side in one operation. This closes the
  // TOCTOU race where two concurrent bookings could both pass a separate length check.
  const booked = await WellnessSlot.findOneAndUpdate(
    {
      _id: slot._id,
      bookedBy: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$bookedBy' }, '$capacity'] }
    },
    { $addToSet: { bookedBy: req.user._id } },
    { new: true }
  );
  if (!booked) {
    return res.status(409).json({ message: 'Slot is full' });
  }
  res.json(slotView(booked, me));
});

export default router;
