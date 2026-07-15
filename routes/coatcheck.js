// ===== CONVENE BACKEND: routes/coatcheck.js =====
// Coat Check — attendees browse coat-check / bag-storage locations for an event
// and reserve a storage spot. Each location is annotated for the signed-in user
// with how many spots are taken, how many are left, and whether they hold a
// reservation. Reserving is a toggle and is idempotent per direction; the route
// enforces capacity so a full location can't be over-booked (you can always
// release a spot you already hold). For whoever holds a reservation the GET
// returns a deterministic pickup ticket code derived from their user id + the
// slot id — no secret is stored on the document and the value is stable.
import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import CoatCheckSlot from '../models/CoatCheckSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Derive a short, stable pickup ticket code from the user id + slot id. Same
// inputs always yield the same code (no Math.random), so the attendee sees a
// consistent ticket across reloads and devices.
const coatCheckTicket = (slotId, userId) => {
  const hash = crypto
    .createHash('sha256')
    .update(`${String(slotId)}:${String(userId)}`)
    .digest('hex')
    .toUpperCase();
  return `CC-${hash.slice(0, 4)}-${hash.slice(4, 8)}`;
};

// Shape a coat-check location for the client, annotated for the signed-in user.
const coatCheckView = (s, me) => {
  const reservedCount = (s.reservedBy || []).length;
  const mine = (s.reservedBy || []).some((u) => String(u) === me);
  return {
    id: String(s._id),
    location: s.location,
    label: s.label,
    capacity: s.capacity,
    reservedCount,
    spotsLeft: Math.max(0, s.capacity - reservedCount),
    mine,
    // Only surface a ticket code for the location the attendee actually holds.
    ticketCode: mine ? coatCheckTicket(s._id, me) : '',
    createdAt: s.createdAt
  };
};

// GET /?event=  — coat-check locations for an event, each with its reserved
// count, spots left, whether it's mine, and (if mine) my pickup ticket code.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Reads of these member-generated reservations require event membership.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view coat check' });
  }

  const slots = await CoatCheckSlot.find({ event }).sort({ createdAt: 1 });
  res.json(slots.map((s) => coatCheckView(s, me)));
});

// POST /:id/reserve  — toggle a coat-check reservation (idempotent per
// direction). Reserving is rejected if the location is full; releasing a spot
// you already hold always works.
router.post('/:id/reserve', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid coat-check location' });
  }
  const slot = await CoatCheckSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Coat-check location not found' });

  // Authorization: only attendees of the slot's event may reserve here (prevents
  // reserving — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to reserve coat check' });
  }

  const already = slot.reservedBy.some((u) => String(u) === me);
  if (already) {
    // Release the reservation.
    const updated = await CoatCheckSlot.findByIdAndUpdate(
      slot._id,
      { $pull: { reservedBy: req.user._id } },
      { new: true }
    );
    return res.json(coatCheckView(updated, me));
  }

  // Reserve atomically: only add the user if they are not already reserved AND
  // the location is below capacity, evaluated server-side in one operation. This
  // closes the TOCTOU race where two concurrent reservations could both pass a
  // separate length check.
  const reserved = await CoatCheckSlot.findOneAndUpdate(
    {
      _id: slot._id,
      reservedBy: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$reservedBy' }, '$capacity'] }
    },
    { $addToSet: { reservedBy: req.user._id } },
    { new: true }
  );
  if (!reserved) {
    return res.status(409).json({ message: 'Coat-check location is full' });
  }
  res.json(coatCheckView(reserved, me));
});

export default router;
