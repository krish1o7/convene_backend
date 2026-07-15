// ===== CONVENE BACKEND: routes/heatmap.js =====
// Networking Heatmap — shows how busy each venue networking zone is right now.
// The busyness is INDICATIVE, not measured: for each zone we derive a stable
// 0–100 value from a hash of the zone id combined with the current hour, so the
// board changes through the day and on refresh without any sensor data and
// without non-deterministic Math.random() in the handler. Reading the board
// requires being a member of the event (it's member-generated venue content),
// so we gate the GET on EventMembership.
import express from 'express';
import mongoose from 'mongoose';
import NetworkingZone from '../models/NetworkingZone.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// A small, stable string hash (djb2). Deterministic for a given zone id, so the
// synthetic busyness is reproducible across requests within the same hour.
const heatmapHash = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h >>> 0;
};

// Map a 0–100 busyness to a human level label used for the colored Pill.
const heatmapLevel = (busyness) => {
  if (busyness >= 80) return 'Packed';
  if (busyness >= 55) return 'Busy';
  if (busyness >= 25) return 'Moderate';
  return 'Quiet';
};

// Shape a zone for the client with its indicative busyness for the current hour.
// Combining the zone-id hash with the hour gives each zone its own daily rhythm
// while staying deterministic within the hour (so a refresh is stable, and the
// board still shifts as the day goes on).
const zoneView = (z) => {
  const hour = new Date().getHours();
  const base = heatmapHash(String(z._id));
  // Blend the id hash with the hour so different zones peak at different times.
  const busyness = (base + hour * 37 + ((base >> 5) % (hour + 7)) * 11) % 101;
  return {
    id: String(z._id),
    name: z.name,
    location: z.location || '',
    capacityHint: z.capacityHint,
    busyness,
    level: heatmapLevel(busyness)
  };
};

// GET /?event=  — the event's networking zones, each annotated with an
// indicative busyness (0–100) and level label for the current hour. Members
// only — joining the event is required to read its venue heatmap.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its heatmap.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the networking heatmap' });
  }

  const zones = await NetworkingZone.find({ event }).sort({ createdAt: 1 });
  res.json(zones.map((z) => zoneView(z)));
});

export default router;
