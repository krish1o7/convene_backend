// ===== CONVENE BACKEND: routes/cityguide.js =====
// City Guide — local recommendations around the venue (food, coffee, sights,
// essentials, nightlife) for an event. List a place's recommendations, optionally
// filtered by category, each annotated with a save count and whether the
// signed-in user has saved it. Saving is a toggleable set, so it's idempotent per
// direction. Organizers of the event may add new places; anyone may save.
import express from 'express';
import mongoose from 'mongoose';
import CityPlace from '../models/CityPlace.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['food', 'coffee', 'sights', 'essentials', 'nightlife'];

// Shape a place for the client, annotated for the signed-in user.
const placeView = (p, me) => ({
  id: String(p._id),
  event: String(p.event),
  name: p.name,
  category: p.category,
  description: p.description || '',
  distance: p.distance || '',
  priceLevel: p.priceLevel || 0,
  url: p.url || '',
  saveCount: (p.savedBy || []).length,
  saved: (p.savedBy || []).some((u) => String(u) === me),
  createdAt: p.createdAt
});

// GET /?event=<id>&category=<opt>  — an event's recommendations, newest first,
// optionally filtered by category, each annotated with its save count and whether
// I've saved it.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, category } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const filter = { event };
  if (category && CATEGORIES.includes(category)) filter.category = category;
  const places = await CityPlace.find(filter).sort({ createdAt: -1 });
  res.json(places.map((p) => placeView(p, me)));
});

// POST /:id/save  — toggle saving a place (idempotent per direction).
router.post('/:id/save', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid place' });
  }
  const place = await CityPlace.findById(req.params.id);
  if (!place) return res.status(404).json({ message: 'Place not found' });

  const already = place.savedBy.some((u) => String(u) === me);
  if (already) {
    place.savedBy = place.savedBy.filter((u) => String(u) !== me);
  } else {
    place.savedBy.push(req.user._id);
  }
  await place.save();
  res.json(placeView(place, me));
});

// POST /  {event, name, category, description, distance, priceLevel, url}  — add a
// new place (organizer action).
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, name, category, description = '', distance = '', priceLevel = 0, url = '' } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!name || !name.trim()) return res.status(400).json({ message: 'Place name required' });

  // Authorization: only an organizer of the event may add places, so an ordinary
  // attendee can't seed the guide with unvetted listings.
  const membership = await EventMembership.findOne({
    user: req.user._id,
    event,
    role: 'organizer'
  });
  if (!membership) {
    return res.status(403).json({ message: 'Only event organizers can add places' });
  }

  const safeCategory = CATEGORIES.includes(category) ? category : 'food';
  const n = Number(priceLevel);
  const safePrice = Number.isFinite(n) ? Math.max(0, Math.min(Math.floor(n), 3)) : 0;

  const place = await CityPlace.create({
    event,
    name: name.trim(),
    category: safeCategory,
    description: String(description || '').trim(),
    distance: String(distance || '').trim(),
    priceLevel: safePrice,
    url: String(url || '').trim(),
    savedBy: []
  });
  res.status(201).json(placeView(place, me));
});

export default router;
