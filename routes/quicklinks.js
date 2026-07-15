// ===== CONVENE BACKEND: routes/quicklinks.js =====
// Quick Links — a one-stop hub of the important links and shortcuts for an event
// (venue map, schedule, Wi-Fi, code of conduct, help desk, social channels, and
// any external resources). This is read-only for attendees: the organizer curates
// the list and its order, and members of the event browse it sorted by `order`.
// Reading the hub requires event membership, since it's part of an event's
// attendee-facing material rather than a public, cross-event resource.
import express from 'express';
import mongoose from 'mongoose';
import QuickLink from '../models/QuickLink.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a quick link for the client (projected object keyed by `id`).
const quickLinkView = (l) => ({
  id: String(l._id),
  title: l.title,
  subtitle: l.subtitle || '',
  kind: l.kind,
  url: l.url || '',
  order: l.order,
  createdAt: l.createdAt
});

// GET /?event=  — the event's quick links, in their organizer-chosen order.
// Requires event membership: the hub is part of the event's attendee material,
// so only people who've joined the event may read it.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its quick links.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see its quick links' });
  }

  const links = await QuickLink.find({ event }).sort({ order: 1, createdAt: 1 });
  res.json(links.map(quickLinkView));
});

export default router;
