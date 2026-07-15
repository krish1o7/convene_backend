// ===== CONVENE BACKEND: routes/floormap.js =====
// Floor-map wayfinding. Attendees list the maps for an event; organizers publish a
// map with an image and a set of labelled pins. Validated pain: attendees can't
// orient themselves in an unfamiliar venue, so we give every hall a navigable map.
import express from 'express';
import FloorMap from '../models/FloorMap.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// List the floor maps for an event, newest first.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const maps = await FloorMap.find(filter).sort({ createdAt: -1 });
  res.json(maps);
});

// (Organizer) Publish a floor map. Pins are clamped to the 0..1 range so a bad
// coordinate can never push a marker off the client canvas.
router.post('/', async (req, res) => {
  const { event, name, imageUrl = '', pins = [] } = req.body || {};
  if (!event || !name) return res.status(400).json({ message: 'event and name are required' });

  const clamp = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return 0.5;
    return Math.min(1, Math.max(0, v));
  };

  const cleanPins = (Array.isArray(pins) ? pins : [])
    .filter((p) => p && p.label)
    .map((p) => ({
      label: String(p.label),
      room: p.room ? String(p.room) : '',
      x: clamp(p.x),
      y: clamp(p.y)
    }));

  const map = await FloorMap.create({ event, name, imageUrl, pins: cleanPins });
  res.status(201).json(map);
});

export default router;
