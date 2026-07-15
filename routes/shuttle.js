// ===== CONVENE BACKEND: routes/shuttle.js =====
// Venue shuttle routes & schedule for an event. Shuttles are complimentary, so
// there is nothing to join or toggle — this is a read-only board. Each route is
// projected with its stops and full departure list, plus a computed
// `nextDeparture`: the earliest departure that is still ahead of server time, or
// (as a demo fallback when the whole schedule is in the past) the very first
// departure so the card is never blank. When the next departure is genuinely
// upcoming we also attach a relative `nextInMinutes` so the UI can render an
// "in X min" badge without trusting the client clock.
import express from 'express';
import ShuttleRoute from '../models/ShuttleRoute.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a route for the client, keyed by `id`, with the next departure computed
// against the supplied `now`.
const routeView = (r, now) => {
  const departures = (r.departures || [])
    .map((d) => new Date(d))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a - b);

  // The earliest departure still ahead of now, else the first one as a fallback
  // so the card is never blank (the seeded schedule may be dated in the past).
  const upcoming = departures.find((d) => d >= now);
  const nextDeparture = upcoming || departures[0] || null;
  // Only a genuinely future departure gets a relative "in X min" string.
  const nextInMinutes = upcoming
    ? Math.max(0, Math.round((upcoming - now) / 60000))
    : null;

  return {
    id: String(r._id),
    name: r.name,
    from: r.from,
    to: r.to,
    stops: r.stops || [],
    departures: departures.map((d) => d.toISOString()),
    note: r.note || '',
    nextDeparture: nextDeparture ? nextDeparture.toISOString() : null,
    nextInMinutes
  };
};

// GET /api/shuttle?event=<id>  — the event's shuttle routes in a stable order,
// each with its computed next departure.
router.get('/', async (req, res) => {
  const event = req.query.event;
  if (!event) return res.status(400).json({ message: 'event query param required' });

  const routes = await ShuttleRoute.find({ event }).sort({ createdAt: 1 }).lean();
  const now = new Date();
  res.json(routes.map((r) => routeView(r, now)));
});

export default router;
