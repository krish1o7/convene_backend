// ===== CONVENE BACKEND: routes/sensory.js =====
// Sensory Map — a sensory-friendly guide to an event's spaces for neurodivergent
// attendees. Each space is rated on three axes (noise, lighting, crowding) and
// carries a free-form note with quiet-route tips. This surface is read-only for
// the client: attendees browse the spaces to plan calmer routes through the
// venue. Reads of this member-generated guide are gated by EventMembership, so
// only attendees who have joined the event can see its spaces.
import express from 'express';
import mongoose from 'mongoose';
import SensorySpace from '../models/SensorySpace.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a space for the client, keyed by `id`.
const sensorySpaceView = (s) => ({
  id: String(s._id),
  name: s.name,
  location: s.location || '',
  noiseLevel: s.noiseLevel,
  lighting: s.lighting,
  crowding: s.crowding,
  note: s.note || '',
  createdAt: s.createdAt
});

// GET /?event=  — an event's sensory spaces, ordered by name. Read access is
// limited to attendees who have joined the event (member-generated content).
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its sensory map.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its sensory map' });
  }

  const spaces = await SensorySpace.find({ event }).sort({ name: 1 });
  res.json(spaces.map((s) => sensorySpaceView(s)));
});

export default router;
