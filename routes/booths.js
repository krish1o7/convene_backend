// ===== CONVENE BACKEND: routes/booths.js =====
// Booth Map — an exhibitor booth locator for an event's expo floor. Attendees
// browse sponsor booths (each annotated with whether they've saved it to visit),
// optionally filtered to a single zone, and toggle a booth onto/off their
// personal "saved to visit" list. Saving is a toggleable set, so it's idempotent
// per direction and counts each person exactly once. Reading the floor and saving
// a booth both require EventMembership, since the floor and the saved set are
// member-generated, event-scoped state.
import express from 'express';
import mongoose from 'mongoose';
import BoothMapEntry from '../models/BoothMapEntry.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a booth for the client, annotated for the signed-in user.
const boothView = (b, me) => ({
  id: String(b._id),
  sponsor: b.sponsor,
  boothNumber: b.boothNumber,
  zone: b.zone || '',
  hall: b.hall || '',
  description: b.description || '',
  saved: (b.savedBy || []).some((u) => String(u) === me),
  savedCount: (b.savedBy || []).length,
  createdAt: b.createdAt
});

// GET /?event=&zone=  — an event's booths, ordered by zone then booth number,
// each annotated with whether I've saved it. Reading the floor requires
// EventMembership (the floor is member-scoped, event-scoped content). An optional
// `zone` narrows the list to a single zone.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, zone } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its expo floor.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the booth map' });
  }

  const query = { event };
  if (zone && zone.trim()) query.zone = zone.trim();

  const booths = await BoothMapEntry.find(query).sort({ zone: 1, boothNumber: 1 });
  res.json(booths.map((b) => boothView(b, me)));
});

// POST /:id/save  — toggle a booth onto/off your "saved to visit" list
// (idempotent per direction). Requires EventMembership of the booth's event so
// you can't squat on the saved set of an event you haven't joined.
router.post('/:id/save', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid booth' });
  }
  const booth = await BoothMapEntry.findById(req.params.id);
  if (!booth) return res.status(404).json({ message: 'Booth not found' });

  // Authorization: only attendees of the booth's event may save it.
  const member = await EventMembership.findOne({ user: req.user._id, event: booth.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to save booths' });
  }

  const already = booth.savedBy.some((u) => String(u) === me);
  if (already) {
    // Remove the booth from my saved list atomically.
    const updated = await BoothMapEntry.findByIdAndUpdate(
      booth._id,
      { $pull: { savedBy: req.user._id } },
      { new: true }
    );
    return res.json(boothView(updated, me));
  }

  // Add the booth to my saved list atomically; $addToSet keeps the set unique so
  // concurrent saves can't double-add me.
  const saved = await BoothMapEntry.findByIdAndUpdate(
    booth._id,
    { $addToSet: { savedBy: req.user._id } },
    { new: true }
  );
  res.json(boothView(saved, me));
});

export default router;
