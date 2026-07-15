// ===== CONVENE BACKEND: routes/sponsordemos.js =====
// Sponsor Demos — attendees browse upcoming product-demo slots for an event and
// book a seat with a sponsor. Each demo is annotated for the signed-in user with
// how many seats are taken, how many are left, and whether they've booked it.
// Booking is a toggle and is idempotent per direction; the route enforces
// capacity with an atomic guard so a full demo can't be over-booked (you can
// always release a seat you already hold). Booking requires event membership.
import express from 'express';
import mongoose from 'mongoose';
import SponsorDemo from '../models/SponsorDemo.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a demo for the client, annotated for the signed-in user.
const demoView = (d, me) => {
  const bookedCount = (d.bookedBy || []).length;
  return {
    id: String(d._id),
    sponsorName: d.sponsorName,
    product: d.product,
    description: d.description || '',
    startTime: d.startTime,
    durationMin: d.durationMin,
    capacity: d.capacity,
    bookedCount,
    spotsLeft: Math.max(0, d.capacity - bookedCount),
    joined: (d.bookedBy || []).some((u) => String(u) === me),
    createdAt: d.createdAt
  };
};

// GET /?event=  — upcoming sponsor demos for an event, soonest first, each with
// its booked count, spots left, and whether I've booked it. Demo fallback: if
// nothing is upcoming, surface the earliest demos so the board isn't empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const upcoming = await SponsorDemo.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });
  // Fallback: if none are upcoming (e.g. seeded dates are not "today"), surface
  // the earliest demos so the board is never empty during a demo.
  const demos = upcoming.length
    ? upcoming
    : await SponsorDemo.find({ event }).sort({ startTime: 1 });
  res.json(demos.map((d) => demoView(d, me)));
});

// POST /:id/book  — toggle booking a seat (idempotent per direction). Booking is
// rejected if the demo is full; releasing a seat you already hold always works.
router.post('/:id/book', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid demo' });
  }
  const demo = await SponsorDemo.findById(req.params.id);
  if (!demo) return res.status(404).json({ message: 'Demo not found' });

  // Authorization: only attendees of the demo's event may book it (prevents
  // booking — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: demo.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to book sponsor demos' });
  }

  const already = demo.bookedBy.some((u) => String(u) === me);
  if (already) {
    // Cancel the booking.
    const updated = await SponsorDemo.findByIdAndUpdate(
      demo._id,
      { $pull: { bookedBy: req.user._id } },
      { new: true }
    );
    return res.json(demoView(updated, me));
  }

  // Book atomically: only add the user if they are not already booked AND the
  // demo is below capacity, evaluated server-side in one operation. This closes
  // the TOCTOU race where two concurrent bookings could both pass a separate
  // length check.
  const booked = await SponsorDemo.findOneAndUpdate(
    {
      _id: demo._id,
      bookedBy: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$bookedBy' }, '$capacity'] }
    },
    { $addToSet: { bookedBy: req.user._id } },
    { new: true }
  );
  if (!booked) {
    return res.status(409).json({ message: 'Demo is full' });
  }
  res.json(demoView(booked, me));
});

export default router;
