// ===== CONVENE BACKEND: routes/wifi.js =====
// Venue WiFi & Connectivity Guide — the networks attendees need to get online at
// an event, grouped by venue area, plus a fixed set of connectivity tips (use
// 5GHz, eduroam, captive-portal guidance). Read-only for attendees: organizers
// publish the networks and there are no member writes here, so credentials are
// surfaced as-is. The tips are a static, server-defined set returned alongside
// the networks so the client never has to hard-code them.
import express from 'express';
import mongoose from 'mongoose';
import WifiNetwork from '../models/WifiNetwork.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The fixed connectivity tips served alongside every event's networks. These are
// general venue-WiFi best practices, not per-event data, so they live here as a
// static set rather than in the database.
const WIFI_TIPS = [
  {
    id: 'tip-5ghz',
    title: 'Prefer the 5GHz band',
    detail: 'If your device offers a "-5G" network, join it. The 5GHz band is far less congested in a packed hall and gives you a steadier connection.',
    symbol: 'antenna.radiowaves.left.and.right'
  },
  {
    id: 'tip-eduroam',
    title: 'eduroam is available',
    detail: 'Academic attendees can connect via eduroam using their home institution credentials — no conference password needed, and it roams across the venue.',
    symbol: 'graduationcap'
  },
  {
    id: 'tip-portal',
    title: 'Watch for the sign-in page',
    detail: 'After joining, open a browser if a captive-portal sign-in page does not appear automatically. Accept the terms to finish connecting.',
    symbol: 'safari'
  },
  {
    id: 'tip-forget',
    title: 'Trouble connecting? Forget and rejoin',
    detail: 'If a network hangs at "obtaining IP address", forget it in your WiFi settings and rejoin. This clears a stale lease from a previous area.',
    symbol: 'arrow.clockwise'
  }
];

// Shape a network for the client, keyed by `id`.
const wifiNetworkView = (n) => ({
  id: String(n._id),
  area: n.area,
  ssid: n.ssid,
  password: n.password || '',
  note: n.note || '',
  createdAt: n.createdAt
});

// GET /?event=<id>  — an event's WiFi networks grouped logically by area, plus
// the fixed connectivity tips. Read-only; returns { networks, tips }.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const networks = await WifiNetwork.find({ event })
    .sort({ area: 1, ssid: 1 })
    .lean();

  res.json({
    networks: networks.map(wifiNetworkView),
    tips: WIFI_TIPS
  });
});

export default router;
