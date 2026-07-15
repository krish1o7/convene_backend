// ===== CONVENE BACKEND: routes/jobfair.js =====
// Job Fair — a recruiting schedule of company booths for an event, distinct from
// the opportunity board and the interview scheduler. Attendees browse upcoming
// booths (each company, the roles it's hiring for, when and where, and how many
// RSVP spots remain) and RSVP to drop by. Each booth comes back annotated for the
// signed-in user with its RSVP count, spots left, and whether they've RSVP'd.
// RSVP is a toggleable set, so it's idempotent per direction; the route enforces
// capacity atomically so a full booth can't be over-booked (you can always
// release an RSVP you already hold).
import express from 'express';
import mongoose from 'mongoose';
import JobFairBooth from '../models/JobFairBooth.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a booth for the client, annotated for the signed-in user.
const jobFairBoothView = (b, me) => {
  const rsvpCount = (b.rsvps || []).length;
  return {
    id: String(b._id),
    company: b.company,
    roles: b.roles || [],
    startTime: b.startTime,
    location: b.location || '',
    capacity: b.capacity,
    rsvpCount,
    spotsLeft: Math.max(0, b.capacity - rsvpCount),
    full: rsvpCount >= b.capacity,
    mine: (b.rsvps || []).some((u) => String(u) === me),
    createdAt: b.createdAt
  };
};

// GET /?event=  — upcoming booths for an event, soonest first, each with its
// RSVP count, spots left, and whether I've RSVP'd. Demo fallback: if nothing is
// upcoming (e.g. the seeded fair's dates are not "today"), surface the booths
// anyway in chronological order so the schedule is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const upcoming = await JobFairBooth.find({ event, startTime: { $gte: new Date() } })
    .sort({ startTime: 1 });

  // Fall back to the earliest booths when none are upcoming, so the fair always
  // shows something during a demo whose dates aren't today.
  const booths = upcoming.length
    ? upcoming
    : await JobFairBooth.find({ event }).sort({ startTime: 1 });

  res.json(booths.map((b) => jobFairBoothView(b, me)));
});

// POST /:id/rsvp  — toggle your RSVP to a booth (idempotent per direction). An
// RSVP is rejected if the booth is full; releasing an RSVP you already hold
// always works.
router.post('/:id/rsvp', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid booth' });
  }
  const booth = await JobFairBooth.findById(req.params.id);
  if (!booth) return res.status(404).json({ message: 'Booth not found' });

  // Authorization: only attendees of the booth's event may RSVP (prevents
  // RSVP'ing — and capacity-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: booth.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to RSVP to job fair booths' });
  }

  const already = booth.rsvps.some((u) => String(u) === me);
  if (already) {
    // Cancel the RSVP.
    const updated = await JobFairBooth.findByIdAndUpdate(
      booth._id,
      { $pull: { rsvps: req.user._id } },
      { new: true }
    );
    return res.json(jobFairBoothView(updated, me));
  }

  // RSVP atomically: only add the user if they are not already RSVP'd AND the
  // booth is below capacity, evaluated server-side in one operation. This closes
  // the TOCTOU race where two concurrent RSVPs could both pass a separate length
  // check.
  const booked = await JobFairBooth.findOneAndUpdate(
    {
      _id: booth._id,
      rsvps: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$rsvps' }, '$capacity'] }
    },
    { $addToSet: { rsvps: req.user._id } },
    { new: true }
  );
  if (!booked) {
    return res.status(409).json({ message: 'Booth is full' });
  }
  res.json(jobFairBoothView(booked, me));
});

export default router;
