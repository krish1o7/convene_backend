// ===== CONVENE BACKEND: routes/dining.js =====
// Dining Reservations — organized group dinners at local restaurants during an
// event. Browse upcoming dinners (each annotated for the signed-in user with how
// many seats are taken, how many are left, and whether they've joined) and toggle
// a seat. Joining is a toggle and is idempotent per direction; the route enforces
// capacity so a full table can't be over-booked (you can always release a seat you
// already hold). Booking requires EventMembership of the dinner's event.
import express from 'express';
import mongoose from 'mongoose';
import DiningEvent from '../models/DiningEvent.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a dinner for the client, annotated for the signed-in user.
const diningView = (d, me) => {
  const seatCount = (d.seats || []).length;
  return {
    id: String(d._id),
    restaurant: d.restaurant,
    cuisine: d.cuisine || '',
    description: d.description || '',
    location: d.location || '',
    startTime: d.startTime,
    priceLevel: d.priceLevel,
    capacity: d.capacity,
    seatCount,
    spotsLeft: Math.max(0, d.capacity - seatCount),
    joined: (d.seats || []).some((u) => String(u) === me),
    createdAt: d.createdAt
  };
};

// GET /?event=  — upcoming dinners for an event, soonest first, each with its
// seat count, spots left, and whether I've joined. Demo fallback: if none are
// upcoming (e.g. the seeded dates are in the past), surface the earliest dinners
// so the list is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const now = new Date();
  let dinners = await DiningEvent.find({ event, startTime: { $gte: now } })
    .sort({ startTime: 1 });

  // Demo fallback: nothing upcoming — surface the earliest dinners so the board
  // isn't empty during a demo.
  if (dinners.length === 0) {
    dinners = await DiningEvent.find({ event }).sort({ startTime: 1 });
  }

  res.json(dinners.map((d) => diningView(d, me)));
});

// POST /:id/join  — toggle a seat at a dinner (idempotent per direction). Joining
// is rejected if the table is full; releasing a seat you already hold always works.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid dinner' });
  }
  const dinner = await DiningEvent.findById(req.params.id);
  if (!dinner) return res.status(404).json({ message: 'Dinner not found' });

  // Authorization: only attendees of the dinner's event may join it (prevents
  // joining — and seat-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: dinner.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to reserve a seat' });
  }

  const already = dinner.seats.some((u) => String(u) === me);
  if (already) {
    // Release the seat.
    const updated = await DiningEvent.findByIdAndUpdate(
      dinner._id,
      { $pull: { seats: req.user._id } },
      { new: true }
    );
    return res.json(diningView(updated, me));
  }

  // Claim a seat atomically: only add the user if they're not already seated AND
  // the table is below capacity, evaluated server-side in one operation. This
  // closes the TOCTOU race where two concurrent joins could both pass a separate
  // length check.
  const joined = await DiningEvent.findOneAndUpdate(
    {
      _id: dinner._id,
      seats: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$seats' }, '$capacity'] }
    },
    { $addToSet: { seats: req.user._id } },
    { new: true }
  );
  if (!joined) {
    return res.status(409).json({ message: 'Dinner is full' });
  }
  res.json(diningView(joined, me));
});

export default router;
