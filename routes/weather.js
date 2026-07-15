// ===== CONVENE BACKEND: routes/weather.js =====
// Weather & Packing — a venue weather outlook plus a packing checklist for an
// event. The forecast is SYNTHETIC and deterministic: there is no external
// weather API. Daily entries are generated from a seed derived from the event's
// id and each day's date, so the same event always yields the same illustrative
// outlook (stable across refreshes and demos). Packing tips are then derived from
// the conditions that appear across the days. This is a pure read endpoint — it
// mutates no shared state — so beyond the router's auth there is no capacity or
// membership gating to enforce.
import express from 'express';
import mongoose from 'mongoose';
import Event from '../models/Event.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const CONDITIONS = ['sunny', 'cloudy', 'rain', 'storm'];
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 7; // cap the outlook so a long event doesn't return a huge list

// A tiny deterministic hash → a 0..1 float. Mixing the event id with a per-day
// salt gives each day a stable-but-varied pseudo-random value with no external
// source, so the forecast looks realistic yet reproduces exactly every time.
const seededUnit = (seed) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Map the 32-bit hash into [0, 1).
  return ((h >>> 0) % 100000) / 100000;
};

// Generate one day's synthetic forecast from the event id and the day index.
const dayForecast = (eventId, dayDate, index) => {
  const base = `${eventId}:${index}:${dayDate.toISOString().slice(0, 10)}`;
  const r = seededUnit(base);
  const r2 = seededUnit(`${base}:t`);

  // Pick a condition weighted toward fair weather, with the occasional storm.
  let condition;
  if (r < 0.5) condition = 'sunny';
  else if (r < 0.78) condition = 'cloudy';
  else if (r < 0.93) condition = 'rain';
  else condition = 'storm';

  // A pleasant mid-range high (16–28°C) nudged down on wetter days; a low ~8°C
  // beneath it. precipChance scales with how wet the condition is.
  let high = Math.round(16 + r2 * 12);
  let precip;
  switch (condition) {
    case 'storm': high -= 4; precip = 70 + Math.round(r2 * 25); break;
    case 'rain':  high -= 2; precip = 45 + Math.round(r2 * 30); break;
    case 'cloudy': precip = 15 + Math.round(r2 * 20); break;
    default: precip = Math.round(r2 * 10); break; // sunny
  }
  const low = high - (6 + Math.round(r * 4));

  return {
    date: dayDate,
    highC: high,
    lowC: low,
    condition,
    precipChance: Math.max(0, Math.min(100, precip))
  };
};

// Derive packing tips from the set of conditions and temperatures across the
// outlook. Always returns at least a couple of sensible, generic tips.
const packingTipsFor = (days) => {
  const tips = [];
  const conditions = new Set(days.map((d) => d.condition));
  const lows = days.map((d) => d.lowC);
  const highs = days.map((d) => d.highC);
  const minLow = Math.min(...lows);
  const maxHigh = Math.max(...highs);

  if (conditions.has('rain') || conditions.has('storm')) {
    tips.push('Pack a compact umbrella or a light rain jacket — showers are likely.');
  }
  if (conditions.has('storm')) {
    tips.push('Waterproof footwear is worth it for the stormy day(s).');
  }
  if (conditions.has('sunny')) {
    tips.push('Bring sunglasses and sunscreen for the bright spells.');
  }
  if (minLow <= 12) {
    tips.push('Mornings and evenings get cool — bring a warm layer or sweater.');
  }
  if (maxHigh >= 25) {
    tips.push('Daytime can get warm — pack light, breathable clothing.');
  }
  // Conference-flavored staples, always useful.
  tips.push('Comfortable shoes for walking the venue between sessions.');
  tips.push('A refillable water bottle to stay hydrated through the day.');
  tips.push('A light layer for chilly air-conditioned session rooms.');

  // De-dupe while preserving order.
  return [...new Set(tips)];
};

// GET /api/weather?event=<id>  — a synthetic, deterministic multi-day outlook for
// the event's dates, plus packing tips derived from the conditions. If the event
// has no dates (or they're in the past), the outlook is anchored to today so the
// board is never empty during a demo (date-fallback, mirroring routes/live.js).
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const ev = await Event.findById(event).lean();
  if (!ev) return res.status(404).json({ message: 'Event not found' });

  const eventId = String(ev._id);
  const city = ev.locationName || 'the venue';

  // Determine the span of days to forecast. Prefer the event's own dates; fall
  // back to a today-anchored window when they're missing or already past so the
  // outlook always has upcoming-looking days for the demo.
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let start = ev.startDate ? new Date(ev.startDate) : null;
  let end = ev.endDate ? new Date(ev.endDate) : null;
  if (start) start.setHours(0, 0, 0, 0);
  if (end) end.setHours(0, 0, 0, 0);

  // Fallback: no dates, or the whole event is in the past → anchor to today.
  if (!start || !end || end < today) {
    start = today;
    end = new Date(today.getTime() + 3 * DAY_MS); // a sensible 4-day window
  }

  // Build the (capped) list of calendar days from start through end inclusive.
  const days = [];
  for (let t = start.getTime(); t <= end.getTime() && days.length < MAX_DAYS; t += DAY_MS) {
    days.push(dayForecast(eventId, new Date(t), days.length));
  }
  // Guard against a degenerate empty span.
  if (days.length === 0) {
    days.push(dayForecast(eventId, new Date(start), 0));
  }

  res.json({
    event: eventId,
    city,
    illustrative: true,
    days,
    packingTips: packingTipsFor(days)
  });
});

export default router;
