// ===== CONVENE BACKEND: routes/amenities.js =====
// Venue Amenities Finder — attendees browse the practical amenities for an event
// (restrooms, water, ATMs, lockers, charging, prayer / quiet rooms, first aid,
// coat check), optionally filtered to a single kind. Amenities are member-
// generated venue data, so reads are gated on EventMembership: you must have
// joined the event to see its amenities. The list is read-only here; amenities
// are seeded / curated server-side.
import express from 'express';
import mongoose from 'mongoose';
import Amenity from '../models/Amenity.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The recognised amenity kinds, used to validate the optional filter.
const AMENITY_KINDS = [
  'restroom', 'water', 'atm', 'locker', 'charging', 'prayer', 'firstaid', 'coatcheck'
];

// Shape an amenity for the client, keyed by `id`.
const amenityView = (a) => ({
  id: String(a._id),
  kind: a.kind,
  name: a.name,
  location: a.location,
  floor: a.floor || '',
  note: a.note || '',
  createdAt: a.createdAt
});

// GET /?event=&kind=  — an event's amenities, optionally filtered to one kind,
// grouped by kind then name. Reads require membership of the event.
router.get('/', async (req, res) => {
  const { event, kind } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may read its amenities (member-
  // generated venue content is gated on EventMembership).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its amenities' });
  }

  const query = { event };
  // Apply the kind filter only when it's a recognised value; an unknown filter
  // yields an empty set rather than silently ignoring it.
  if (kind !== undefined && kind !== '' && kind !== 'all') {
    if (!AMENITY_KINDS.includes(kind)) {
      return res.json([]);
    }
    query.kind = kind;
  }

  const amenities = await Amenity.find(query).sort({ kind: 1, name: 1 });
  res.json(amenities.map(amenityView));
});

export default router;
