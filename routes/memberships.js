// ===== CONVENE BACKEND: routes/memberships.js =====
// "My Events": the list of events the user has joined, used to switch the app's
// active event. POST upserts a membership (idempotent join); GET returns the
// user's memberships with the underlying event hydrated for display.
import express from 'express';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const ROLES = ['attendee', 'organizer', 'speaker', 'sponsor'];

function projectEvent(e) {
  if (!e || typeof e !== 'object') return null;
  return {
    _id: String(e._id),
    name: e.name || '',
    locationName: e.locationName || '',
    startDate: e.startDate,
    endDate: e.endDate,
    joinCode: e.joinCode || ''
  };
}

function project(m) {
  return {
    _id: String(m._id),
    event: m.event && m.event._id ? projectEvent(m.event) : String(m.event),
    role: m.role,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt
  };
}

// GET / — my memberships, newest first, with the event hydrated for the UI.
router.get('/', async (req, res) => {
  const items = await EventMembership.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate('event', 'name locationName startDate endDate joinCode');
  res.json(items.map(project));
});

// POST / {event,role?} — join (or update) a membership. Idempotent per event.
router.post('/', async (req, res) => {
  const { event, role } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (role !== undefined && !ROLES.includes(role)) {
    return res.status(400).json({ message: `role must be one of: ${ROLES.join(', ')}` });
  }

  const update = role !== undefined ? { $set: { role } } : {};
  const membership = await EventMembership.findOneAndUpdate(
    { user: req.user._id, event },
    update,
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).populate('event', 'name locationName startDate endDate joinCode');

  res.status(201).json(project(membership));
});

export default router;
