// ===== CONVENE BACKEND: routes/groupphoto.js =====
// Group Photo — attendees browse upcoming scheduled group-photo slots for an
// event (the conference group shot, track photos, first-timers' photos) and
// reserve a spot. Each slot is annotated for the signed-in user with how many
// spots are taken, how many are left, and whether they've reserved it. Reserving
// is a toggle and is idempotent per direction; the route enforces capacity so a
// full slot can't be over-reserved (you can always release a spot you already
// hold).
import express from 'express';
import mongoose from 'mongoose';
import GroupPhotoSlot from '../models/GroupPhotoSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a photo slot for the client, annotated for the signed-in user.
const groupPhotoView = (s, me) => {
  const reservedCount = (s.reservedBy || []).length;
  return {
    id: String(s._id),
    title: s.title,
    location: s.location || '',
    startTime: s.startTime,
    capacity: s.capacity,
    reservedCount,
    spotsLeft: Math.max(0, s.capacity - reservedCount),
    mine: (s.reservedBy || []).some((u) => String(u) === me),
    createdAt: s.createdAt
  };
};

// GET /?event=  — upcoming photo slots for an event, soonest first, each with its
// reserved count, spots left, and whether I've reserved it. If none are upcoming
// (e.g. the seeded program's dates are in the past during a demo), fall back to
// the event's earliest slots so the board is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const upcoming = await GroupPhotoSlot.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });
  const slots = upcoming.length
    ? upcoming
    : await GroupPhotoSlot.find({ event }).sort({ startTime: 1 });
  res.json(slots.map((s) => groupPhotoView(s, me)));
});

// POST /:id/reserve  — toggle reserving a spot (idempotent per direction).
// Reserving is rejected if the slot is full; releasing a spot you already hold
// always works.
router.post('/:id/reserve', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const slot = await GroupPhotoSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only attendees of the slot's event may reserve it (prevents
  // reserving — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to reserve a group photo spot' });
  }

  const already = slot.reservedBy.some((u) => String(u) === me);
  if (already) {
    // Cancel the reservation.
    const updated = await GroupPhotoSlot.findByIdAndUpdate(
      slot._id,
      { $pull: { reservedBy: req.user._id } },
      { new: true }
    );
    return res.json(groupPhotoView(updated, me));
  }

  // Reserve atomically: only add the user if they are not already reserved AND the
  // slot is below capacity, evaluated server-side in one operation. This closes the
  // TOCTOU race where two concurrent reservations could both pass a separate length
  // check.
  const reserved = await GroupPhotoSlot.findOneAndUpdate(
    {
      _id: slot._id,
      reservedBy: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$reservedBy' }, '$capacity'] }
    },
    { $addToSet: { reservedBy: req.user._id } },
    { new: true }
  );
  if (!reserved) {
    return res.status(409).json({ message: 'Slot is full' });
  }
  res.json(groupPhotoView(reserved, me));
});

export default router;
