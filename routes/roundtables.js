// ===== CONVENE BACKEND: routes/roundtables.js =====
// Roundtable Discussions — organizer-scheduled topic roundtables that attendees
// sign up for (distinct from attendee-proposed Birds-of-a-Feather). Attendees
// browse upcoming roundtables for an event, each annotated for the signed-in
// user with how many seats are taken, how many remain, and whether they've
// joined. Joining is a toggle and is idempotent per direction; the route
// enforces capacity so a full table can't be over-booked (you can always release
// a seat you already hold).
import express from 'express';
import mongoose from 'mongoose';
import Roundtable from '../models/Roundtable.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a roundtable for the client, annotated for the signed-in user.
const roundtableView = (r, me) => {
  const seatCount = (r.seats || []).length;
  return {
    id: String(r._id),
    topic: r.topic,
    host: r.host || '',
    location: r.location || '',
    startTime: r.startTime,
    capacity: r.capacity,
    seatCount,
    spotsLeft: Math.max(0, r.capacity - seatCount),
    joined: (r.seats || []).some((u) => String(u) === me),
    createdAt: r.createdAt
  };
};

// GET /?event=  — upcoming roundtables for an event, soonest first, each with its
// seat count, spots left, and whether I've joined. Demo fallback: if none are
// upcoming (e.g. the seeded program's dates are not "today"), surface the
// earliest roundtables so the list isn't empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Reads of member-generated seating require membership of the event.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view roundtables' });
  }

  const now = new Date();
  let roundtables = await Roundtable.find({ event, startTime: { $gte: now } })
    .sort({ startTime: 1 });

  // Demo fallback: nothing upcoming — surface the earliest roundtables instead.
  if (roundtables.length === 0) {
    roundtables = await Roundtable.find({ event }).sort({ startTime: 1 });
  }

  res.json(roundtables.map((r) => roundtableView(r, me)));
});

// POST /:id/join  — toggle claiming a seat (idempotent per direction). Joining is
// rejected if the table is full; releasing a seat you already hold always works.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid roundtable' });
  }
  const roundtable = await Roundtable.findById(req.params.id);
  if (!roundtable) return res.status(404).json({ message: 'Roundtable not found' });

  // Authorization: only attendees of the roundtable's event may join it (prevents
  // joining — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: roundtable.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to sign up for roundtables' });
  }

  const already = roundtable.seats.some((u) => String(u) === me);
  if (already) {
    // Give up the seat.
    const updated = await Roundtable.findByIdAndUpdate(
      roundtable._id,
      { $pull: { seats: req.user._id } },
      { new: true }
    );
    return res.json(roundtableView(updated, me));
  }

  // Join atomically: only add the user if they are not already seated AND the
  // table is below capacity, evaluated server-side in one operation. This closes
  // the TOCTOU race where two concurrent joins could both pass a separate check.
  const joined = await Roundtable.findOneAndUpdate(
    {
      _id: roundtable._id,
      seats: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$seats' }, '$capacity'] }
    },
    { $addToSet: { seats: req.user._id } },
    { new: true }
  );
  if (!joined) {
    return res.status(409).json({ message: 'Roundtable is full' });
  }
  res.json(roundtableView(joined, me));
});

export default router;
