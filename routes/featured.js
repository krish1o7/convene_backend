// ===== CONVENE BACKEND: routes/featured.js =====
// Featured Attendees — an organizer-curated "people to meet" spotlight for an
// event. Any attendee of the event can read the lineup (sorted by the explicit
// `order` field, ties broken by creation order); only organizers can add a
// spotlight, gated via EventMembership role 'organizer'. Reads of this
// member-facing lineup still require membership so the lineup stays scoped to
// people who have joined the event.
import express from 'express';
import mongoose from 'mongoose';
import FeaturedAttendee from '../models/FeaturedAttendee.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a featured attendee for the client, keyed by `id`.
const featuredView = (f) => ({
  id: String(f._id),
  name: f.name,
  affiliation: f.affiliation || '',
  blurb: f.blurb || '',
  topics: Array.isArray(f.topics) ? f.topics : [],
  order: f.order || 0,
  createdAt: f.createdAt
});

// Is the signed-in user an organizer of this event?
const isFeaturedOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=  — an event's featured attendees, ordered by `order` then
// creation. Reading the lineup requires membership of the event.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its featured lineup.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see featured attendees' });
  }

  const featured = await FeaturedAttendee.find({ event })
    .sort({ order: 1, createdAt: 1 });
  res.json(featured.map(featuredView));
});

// POST /  {event, name, affiliation, blurb, topics, order}  — add a spotlight.
// Organizer only (gated via EventMembership role 'organizer').
router.post('/', async (req, res) => {
  const { event, name, affiliation, blurb, topics, order } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!name || !name.trim()) return res.status(400).json({ message: 'Name required' });

  // Authorization: only organizers of this event may add featured attendees.
  if (!(await isFeaturedOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Only organizers can add featured attendees' });
  }

  const safeTopics = Array.isArray(topics)
    ? topics.map((t) => String(t).trim()).filter((t) => t).slice(0, 8)
    : [];
  const n = Number(order);
  const safeOrder = Number.isFinite(n) ? Math.floor(n) : 0;

  const featured = await FeaturedAttendee.create({
    event,
    name: name.trim(),
    affiliation: typeof affiliation === 'string' ? affiliation.trim() : '',
    blurb: typeof blurb === 'string' ? blurb.trim() : '',
    topics: safeTopics,
    order: safeOrder
  });

  res.json(featuredView(featured));
});

export default router;
