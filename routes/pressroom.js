// ===== CONVENE BACKEND: routes/pressroom.js =====
// Press & Media Room — an event's organizer-curated press content, surfaced
// read-only to attendees. One endpoint returns everything for the room, grouped
// by kind: press releases (headline + body + optional source link), downloadable
// media-kit assets (name + file link), and press contacts (name + role + email).
// The room is gated on EventMembership: only attendees of the event may read it,
// matching how the rest of the app gates event-scoped content.
import express from 'express';
import mongoose from 'mongoose';
import PressItem from '../models/PressItem.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a press item for the client, keyed by `id`.
const pressItemView = (p) => ({
  id: String(p._id),
  kind: p.kind,
  title: p.title,
  body: p.body || '',
  url: p.url || '',
  contactEmail: p.contactEmail || '',
  createdAt: p.createdAt
});

// GET /?event=  — the full press room for an event, grouped by kind. Each group is
// newest-first. Reading requires membership of the event.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its press room.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the press room' });
  }

  const items = await PressItem.find({ event }).sort({ createdAt: -1 });
  const shaped = items.map(pressItemView);

  res.json({
    releases: shaped.filter((i) => i.kind === 'release'),
    mediakit: shaped.filter((i) => i.kind === 'mediakit'),
    contacts: shaped.filter((i) => i.kind === 'contact')
  });
});

export default router;
