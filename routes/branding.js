// ===== CONVENE BACKEND: routes/branding.js =====
// Organizer branding & theming for an event. GET returns the saved branding (or
// sensible indigo/ochre defaults when none exists yet) so the client always has a
// theme to render the splash and headers. PUT upserts the branding fields.
import express from 'express';
import Branding from '../models/Branding.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const DEFAULTS = {
  primaryColorHex: '#4338CA',
  accentColorHex: '#B45309',
  logoUrl: '',
  splashTagline: ''
};

// Project a (possibly null) document into the client shape, falling back to the
// platform defaults for any unset field.
function shape(doc, eventId) {
  return {
    _id: doc ? doc._id : null,
    event: doc ? doc.event : eventId,
    primaryColorHex: (doc && doc.primaryColorHex) || DEFAULTS.primaryColorHex,
    accentColorHex: (doc && doc.accentColorHex) || DEFAULTS.accentColorHex,
    logoUrl: doc ? doc.logoUrl : DEFAULTS.logoUrl,
    splashTagline: doc ? doc.splashTagline : DEFAULTS.splashTagline
  };
}

// Normalize a hex string to a leading-# 6-digit form when it looks valid,
// otherwise return undefined so the caller leaves the field untouched.
function normalizeHex(value) {
  if (typeof value !== 'string') return undefined;
  let v = value.trim();
  if (!v) return undefined;
  if (!v.startsWith('#')) v = `#${v}`;
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : undefined;
}

// Get branding for an event; returns defaults when none has been configured.
router.get('/', async (req, res) => {
  const eventId = req.query.event;
  if (!eventId) return res.status(400).json({ message: 'event is required' });
  const doc = await Branding.findOne({ event: eventId });
  res.json(shape(doc, eventId));
});

// Upsert branding for an event (organizer action).
router.put('/', async (req, res) => {
  const { event, primaryColorHex, accentColorHex, logoUrl, splashTagline } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });

  const update = {};
  const primary = normalizeHex(primaryColorHex);
  const accent = normalizeHex(accentColorHex);
  if (primary) update.primaryColorHex = primary;
  if (accent) update.accentColorHex = accent;
  if (typeof logoUrl === 'string') update.logoUrl = logoUrl.trim();
  if (typeof splashTagline === 'string') update.splashTagline = splashTagline.trim();

  const doc = await Branding.findOneAndUpdate(
    { event },
    { $set: update, $setOnInsert: { event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(shape(doc, event));
});

export default router;
