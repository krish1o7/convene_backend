// ===== CONVENE BACKEND: routes/photospots.js =====
// Photo Spots — designated photo spots / scenic backdrops around an event's
// venue. Attendees browse the curated spots for an event (each annotated with its
// visit count and whether they've visited it) and mark a spot as visited. Marking
// visited is a toggle and is idempotent per direction: `visitedBy` is a toggleable
// set, so each person counts exactly once and "did I visit?" is a cheap membership
// test. Reads of these member-annotated spots and the visit toggle both require
// EventMembership of the spot's event, so visit counts can't be padded — or even
// read — across events you haven't joined.
import express from 'express';
import mongoose from 'mongoose';
import PhotoSpot from '../models/PhotoSpot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a photo spot for the client, annotated for the signed-in user.
const spotView = (s, me) => ({
  id: String(s._id),
  name: s.name,
  description: s.description || '',
  location: s.location || '',
  hint: s.hint || '',
  visitCount: (s.visitedBy || []).length,
  visited: (s.visitedBy || []).some((u) => String(u) === me),
  createdAt: s.createdAt
});

// GET /?event=  — an event's photo spots, newest first, each with its visit
// count and whether I've visited it. Reading these member-annotated spots
// requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its spots (these carry
  // member-generated visit counts).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see photo spots' });
  }

  const spots = await PhotoSpot.find({ event }).sort({ createdAt: -1 });
  res.json(spots.map((s) => spotView(s, me)));
});

// POST /:id/visit  — toggle whether you've visited a spot (idempotent per
// direction). Requires EventMembership of the spot's event; the toggle is a
// single atomic $addToSet / $pull so concurrent taps can't double-count a visit.
router.post('/:id/visit', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid spot' });
  }
  const spot = await PhotoSpot.findById(req.params.id);
  if (!spot) return res.status(404).json({ message: 'Spot not found' });

  // Authorization: only attendees of the spot's event may mark it visited
  // (prevents padding visit counts across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: spot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to mark photo spots' });
  }

  const already = spot.visitedBy.some((u) => String(u) === me);
  // Toggle atomically so two concurrent taps can't both add (or both remove) the
  // same user and skew the visit count.
  const updated = await PhotoSpot.findByIdAndUpdate(
    spot._id,
    already
      ? { $pull: { visitedBy: req.user._id } }
      : { $addToSet: { visitedBy: req.user._id } },
    { new: true }
  );
  res.json(spotView(updated, me));
});

export default router;
