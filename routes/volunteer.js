// ===== CONVENE BACKEND: routes/volunteer.js =====
// Volunteer / staff shifts for an event. Browse a list of shifts (each annotated
// with how many people signed up, how many spots are left, and whether the
// signed-in user is on it), then toggle your own signup. `signedUp` is a
// toggleable set, so signing up is idempotent per direction and counts each
// person exactly once; capacity is respected when joining (you can always leave).
import express from 'express';
import mongoose from 'mongoose';
import VolunteerShift from '../models/VolunteerShift.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a shift for the client, annotated for the signed-in user.
const shiftView = (s, me) => {
  const signedUpCount = (s.signedUp || []).length;
  return {
    id: String(s._id),
    title: s.title,
    role: s.role || '',
    location: s.location || '',
    startTime: s.startTime,
    durationMin: s.durationMin,
    capacity: s.capacity,
    signedUpCount,
    spotsLeft: Math.max(0, (s.capacity || 0) - signedUpCount),
    mine: (s.signedUp || []).some((u) => String(u) === me)
  };
};

// GET /?event=  — an event's shifts, earliest first. Demo fallback: if no shift
// is upcoming (the seeded program's dates may be in the past relative to now),
// surface the earliest shifts anyway so the screen is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const shifts = await VolunteerShift.find({ event }).sort({ startTime: 1 }).lean();
  const now = new Date();

  // Prefer upcoming shifts; fall back to the earliest shifts when none are
  // upcoming so the board isn't empty during a demo.
  const upcoming = shifts.filter((s) => new Date(s.startTime) >= now);
  const visible = upcoming.length ? upcoming : shifts;

  res.json(visible.map((s) => shiftView(s, me)));
});

// POST /:id/signup  — toggle your signup for a shift (idempotent per direction).
// Joining is capped at capacity; leaving is always allowed. Notifies nobody.
router.post('/:id/signup', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid shift' });
  }
  const shift = await VolunteerShift.findById(req.params.id);
  if (!shift) return res.status(404).json({ message: 'Shift not found' });

  // Authorization: only attendees of the shift's event may sign up (no cross-event
  // capacity squatting).
  const member = await EventMembership.findOne({ user: req.user._id, event: shift.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to sign up for shifts' });
  }

  const already = shift.signedUp.some((u) => String(u) === me);
  if (already) {
    // Cancel the signup.
    const updated = await VolunteerShift.findByIdAndUpdate(
      shift._id,
      { $pull: { signedUp: req.user._id } },
      { new: true }
    );
    return res.json(shiftView(updated, me));
  }

  // Sign up atomically: add the user only if not already signed up AND below
  // capacity, evaluated server-side in one operation (closes the TOCTOU race
  // where two concurrent signups could both pass a separate length check).
  const joined = await VolunteerShift.findOneAndUpdate(
    {
      _id: shift._id,
      signedUp: { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$signedUp' }, '$capacity'] }
    },
    { $addToSet: { signedUp: req.user._id } },
    { new: true }
  );
  if (!joined) {
    return res.status(409).json({ message: 'Shift is full' });
  }
  res.json(shiftView(joined, me));
});

export default router;
