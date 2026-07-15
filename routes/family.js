// ===== CONVENE BACKEND: routes/family.js =====
// Family & Childcare Services — attendees browse the family-friendly services on
// offer at an event (supervised childcare, a nursing room, a quiet family room,
// kids activities, stroller parking), grouped by kind. Bookable services are
// annotated for the signed-in user with how many spots are taken, how many are
// left, and whether they've booked it. Booking is a toggle and is idempotent per
// direction; the route enforces capacity so a full session can't be over-booked
// (you can always release a spot you already hold). Because these services are a
// member-facing event resource, both reads and the book write require event
// membership.
import express from 'express';
import mongoose from 'mongoose';
import FamilyService from '../models/FamilyService.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The order kinds are presented in, with display labels for the client.
const KIND_ORDER = ['childcare', 'nursing_room', 'family_room', 'kids_activity', 'stroller_parking'];
const KIND_LABELS = {
  childcare: 'Childcare',
  nursing_room: 'Nursing Rooms',
  family_room: 'Family Rooms',
  kids_activity: 'Kids Activities',
  stroller_parking: 'Stroller Parking'
};

// Shape a service for the client, annotated for the signed-in user. Booking
// fields are only meaningful for bookable services; informational ones report
// zeroed/null booking state.
const serviceView = (s, me) => {
  const bookedCount = (s.bookedBy || []).length;
  return {
    id: String(s._id),
    kind: s.kind,
    title: s.title,
    description: s.description || '',
    location: s.location || '',
    hours: s.hours || '',
    bookable: !!s.bookable,
    startTime: s.startTime || null,
    capacity: s.capacity,
    bookedCount: s.bookable ? bookedCount : 0,
    spotsLeft: s.bookable ? Math.max(0, s.capacity - bookedCount) : null,
    mine: s.bookable ? (s.bookedBy || []).some((u) => String(u) === me) : false,
    createdAt: s.createdAt
  };
};

// GET /?event=  — an event's family services, grouped by kind in a stable order.
// Reading these member-facing services requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its family services.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view family services' });
  }

  const services = await FamilyService.find({ event }).sort({ startTime: 1, createdAt: 1 });
  const byKind = new Map();
  for (const s of services) {
    const view = serviceView(s, me);
    if (!byKind.has(s.kind)) byKind.set(s.kind, []);
    byKind.get(s.kind).push(view);
  }

  // Emit groups in the canonical kind order, skipping kinds with no services.
  const groups = KIND_ORDER
    .filter((kind) => byKind.has(kind))
    .map((kind) => ({ kind, label: KIND_LABELS[kind], services: byKind.get(kind) }));

  res.json(groups);
});

// POST /:id/book  — toggle booking a bookable service (idempotent per direction).
// Booking is rejected if the service is full or not bookable; releasing a spot
// you already hold always works. Requires membership of the service's event.
router.post('/:id/book', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid service' });
  }
  const service = await FamilyService.findById(req.params.id);
  if (!service) return res.status(404).json({ message: 'Service not found' });

  if (!service.bookable) {
    return res.status(400).json({ message: 'This service is not bookable' });
  }

  // Authorization: only attendees of the service's event may book it (prevents
  // booking — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: service.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to book family services' });
  }

  const already = service.bookedBy.some((u) => String(u) === me);
  if (already) {
    // Cancel the booking.
    const updated = await FamilyService.findByIdAndUpdate(
      service._id,
      { $pull: { bookedBy: req.user._id } },
      { new: true }
    );
    return res.json(serviceView(updated, me));
  }

  // Book atomically: only add the user if they are not already booked AND the
  // service is below capacity, evaluated server-side in one operation. This closes
  // the TOCTOU race where two concurrent bookings could both pass a separate
  // length check.
  const booked = await FamilyService.findOneAndUpdate(
    {
      _id: service._id,
      bookable: true,
      bookedBy: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$bookedBy' }, '$capacity'] }
    },
    { $addToSet: { bookedBy: req.user._id } },
    { new: true }
  );
  if (!booked) {
    return res.status(409).json({ message: 'This service is full' });
  }
  res.json(serviceView(booked, me));
});

export default router;
