// ===== CONVENE BACKEND: routes/sustainability.js =====
// Travel Carbon & Offsets — each attendee estimates the carbon cost of their
// journey to an event and can pledge to offset it. A footprint is owner-scoped:
// only the user who created it can read or change their own row, and there is at
// most one footprint per user per event (upserted as they revise mode/distance).
// `estimateKg` is always computed server-side from the travel mode + distance via
// simple per-km emission factors, so the figure is consistent and can't be
// faked by the client. Alongside the user's own footprint, the GET returns a
// static set of green tips and an event-wide count of attendees who have pledged
// to offset — a gentle nudge that others are doing it too.
import express from 'express';
import mongoose from 'mongoose';
import TravelFootprint from '../models/TravelFootprint.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const MODES = ['flight_short', 'flight_long', 'train', 'car', 'local'];

// Per-km CO2 emission factors (kg CO2 per km), used to compute the estimate
// server-side so every attendee's number is derived the same way.
const FACTORS = {
  flight_short: 0.255,
  flight_long: 0.195,
  train: 0.041,
  car: 0.171,
  local: 0.089
};

// A static set of green tips surfaced alongside the footprint.
const TIPS = [
  {
    id: 'tip-transit',
    title: 'Take transit on-site',
    body: 'Use trams, buses, or walk between the venue and your hotel instead of taxis.'
  },
  {
    id: 'tip-reusable',
    title: 'Bring a reusable bottle',
    body: 'Skip single-use cups — refill stations are available throughout the venue.'
  },
  {
    id: 'tip-digital',
    title: 'Go paperless',
    body: 'Use the in-app program and notes rather than printed handouts.'
  },
  {
    id: 'tip-offset',
    title: 'Offset your flight',
    body: 'A short-haul flight emits ~0.25 kg CO2 per km — pledge to offset it via a verified program.'
  },
  {
    id: 'tip-local',
    title: 'Eat local & plant-forward',
    body: 'Choosing local, plant-based meals at the event meaningfully cuts your food footprint.'
  }
];

// Shape a footprint for the client, keyed by `id`.
const footprintView = (f) => ({
  id: String(f._id),
  mode: f.mode,
  distanceKm: f.distanceKm,
  estimateKg: f.estimateKg,
  offsetPledged: f.offsetPledged,
  createdAt: f.createdAt
});

// Compute the CO2 estimate (kg) from a mode + distance, clamped to sane bounds.
const computeEstimate = (mode, distanceKm) => {
  const factor = FACTORS[mode] ?? FACTORS.local;
  const km = Math.max(0, Number(distanceKm) || 0);
  return Math.round(factor * km * 100) / 100;
};

// GET /?event=  — the signed-in user's footprint for an event (or null if unset),
// plus the static green tips and an event-wide count of attendees who pledged.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const footprint = await TravelFootprint.findOne({ user: me, event });
  const pledgedCount = await TravelFootprint.countDocuments({ event, offsetPledged: true });
  res.json({
    footprint: footprint ? footprintView(footprint) : null,
    tips: TIPS,
    pledgedCount
  });
});

// POST /  {event, mode, distanceKm}  — compute the estimate server-side and
// upsert the signed-in user's footprint for the event.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, mode, distanceKm } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may record a footprint for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to record your travel footprint' });
  }

  const safeMode = MODES.includes(mode) ? mode : 'local';
  const km = Math.max(0, Number(distanceKm) || 0);
  const estimateKg = computeEstimate(safeMode, km);

  // Upsert the owner's single row for this event; preserves an existing pledge.
  const footprint = await TravelFootprint.findOneAndUpdate(
    { user: me, event },
    { $set: { mode: safeMode, distanceKm: km, estimateKg } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(footprintView(footprint));
});

// POST /offset  {pledged}  — set the signed-in user's offset pledge on their
// footprint for the active event. Owner-scoped; requires a footprint to exist.
router.post('/offset', async (req, res) => {
  const me = req.user._id;
  const { event, pledged } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Owner check: only update the requester's own footprint row.
  const footprint = await TravelFootprint.findOneAndUpdate(
    { user: me, event },
    { $set: { offsetPledged: !!pledged } },
    { new: true }
  );
  if (!footprint) {
    return res.status(404).json({ message: 'Estimate your footprint before pledging' });
  }
  res.json(footprintView(footprint));
});

export default router;
