// ===== CONVENE BACKEND: routes/emergency.js =====
// Emergency Info — a calm quick-reference directory of an event's health & safety
// contacts (medical, security, fire, first-aid, on-site pharmacy, accessibility
// support). This is intentionally distinct from the Code-of-Conduct incident
// reporting flow: it's read-mostly logistics, not a report channel. Attendees
// list an event's contacts, grouped and sorted by kind so the screen reads as a
// tidy directory; organizers may add a contact (gated via EventMembership role
// 'organizer'). Each contact comes back as a projected object keyed by `id`.
import express from 'express';
import mongoose from 'mongoose';
import EmergencyContact from '../models/EmergencyContact.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['medical', 'security', 'fire', 'firstaid', 'pharmacy', 'accessibility'];

// A stable display order for the kinds so the directory always reads the same way
// (most-urgent help first), regardless of insertion order.
const KIND_ORDER = {
  medical: 0,
  firstaid: 1,
  security: 2,
  fire: 3,
  pharmacy: 4,
  accessibility: 5
};

// Shape a contact for the client, keyed by `id`.
const contactView = (c) => ({
  id: String(c._id),
  kind: c.kind,
  name: c.name,
  detail: c.detail || '',
  phone: c.phone || '',
  location: c.location || '',
  hours: c.hours || '',
  createdAt: c.createdAt
});

// Is the signed-in user an organizer of this event?
const isOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=  — an event's emergency contacts, grouped/sorted by kind (in a
// stable, most-urgent-first order) and then by name within each kind.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const contacts = await EmergencyContact.find({ event });

  const shaped = contacts
    .map(contactView)
    .sort((a, b) =>
      (KIND_ORDER[a.kind] ?? 99) - (KIND_ORDER[b.kind] ?? 99) ||
      a.name.localeCompare(b.name)
    );
  res.json(shaped);
});

// POST /  {event, kind, name, detail, phone, location, hours}  — add a contact.
// Organizer only (gated via EventMembership role 'organizer'), so attendees can't
// edit the shared safety directory.
router.post('/', async (req, res) => {
  const { event, kind, name, detail, phone, location, hours } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!name || !name.trim()) return res.status(400).json({ message: 'Contact name required' });

  // Authorization: only organizers of this event may add to the directory.
  if (!(await isOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Only organizers can add emergency contacts' });
  }

  const safeKind = KINDS.includes(kind) ? kind : 'medical';

  const contact = await EmergencyContact.create({
    event,
    kind: safeKind,
    name: name.trim(),
    detail: (detail || '').trim(),
    phone: (phone || '').trim(),
    location: (location || '').trim(),
    hours: (hours || '').trim()
  });

  res.json(contactView(contact));
});

export default router;
