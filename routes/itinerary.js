// ===== CONVENE BACKEND: routes/itinerary.js =====
// Itinerary & Trip Planner: a user's private travel plan for an event, rendered on
// the client as a chronological timeline. Each item carries a kind (flight/hotel/
// transport/custom), a title, an optional detail, and a time. Everything here is
// scoped to the requesting user, so one attendee never sees another's plans.
import express from 'express';
import ItineraryItem from '../models/ItineraryItem.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['flight', 'hotel', 'transport', 'custom'];

function project(i) {
  return {
    _id: String(i._id),
    event: String(i.event),
    kind: i.kind,
    title: i.title || '',
    detail: i.detail || '',
    time: i.time,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt
  };
}

// GET /?event= — my itinerary items for an event, earliest first.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event is required' });
  const items = await ItineraryItem.find({ user: req.user._id, event }).sort({ time: 1 });
  res.json(items.map(project));
});

// POST / {event,kind,title,detail,time} — add an item to my itinerary.
router.post('/', async (req, res) => {
  const { event, kind, title = '', detail = '', time } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!KINDS.includes(kind)) {
    return res.status(400).json({ message: `kind must be one of: ${KINDS.join(', ')}` });
  }
  if (!title || !String(title).trim()) return res.status(400).json({ message: 'title is required' });
  const when = time ? new Date(time) : null;
  if (!when || isNaN(when.getTime())) return res.status(400).json({ message: 'a valid time is required' });

  const item = await ItineraryItem.create({
    user: req.user._id,
    event,
    kind,
    title: String(title).trim(),
    detail: String(detail).trim(),
    time: when
  });
  res.status(201).json(project(item));
});

// DELETE /:id — remove one of my itinerary items.
router.delete('/:id', async (req, res) => {
  const result = await ItineraryItem.deleteOne({ _id: req.params.id, user: req.user._id });
  if (result.deletedCount === 0) return res.status(404).json({ message: 'Itinerary item not found' });
  res.json({ ok: true });
});

export default router;
