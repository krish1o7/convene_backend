// ===== CONVENE BACKEND: routes/mappins.js =====
// Map Pins — an attendee's personal, owner-private markers on the venue. Drop a
// labelled pin ("my seat", "great coffee", "meet Sam here") for quick recall.
// Each pin is owner-scoped: only the user who dropped it can list, or delete it.
// List the signed-in user's pins for an event, create a new pin, or delete one.
import express from 'express';
import mongoose from 'mongoose';
import MapPin from '../models/MapPin.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const MAPPIN_KINDS = ['seat', 'food', 'meeting', 'interesting', 'other'];

// Shape a pin for the client, keyed by `id`.
const mapPinView = (p) => ({
  id: String(p._id),
  label: p.label,
  area: p.area || '',
  note: p.note || '',
  kind: p.kind,
  createdAt: p.createdAt
});

// GET /?event=  — the signed-in user's pins for an event, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const pins = await MapPin.find({ user: me, event }).sort({ createdAt: -1 });
  res.json(pins.map(mapPinView));
});

// POST /  {event, label, area, note, kind}  — drop a new pin for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, label, area, note, kind } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!label || !label.trim()) return res.status(400).json({ message: 'Pin label required' });

  const safeKind = MAPPIN_KINDS.includes(kind) ? kind : 'other';

  const pin = await MapPin.create({
    user: me,
    event,
    label: label.trim(),
    area: typeof area === 'string' ? area.trim() : '',
    note: typeof note === 'string' ? note.trim() : '',
    kind: safeKind
  });
  res.json(mapPinView(pin));
});

// DELETE /:id  — remove a pin. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid pin' });
  }
  const pin = await MapPin.findById(req.params.id);
  if (!pin) return res.status(404).json({ message: 'Pin not found' });

  // Authorization: only the owner may delete their pin (prevents IDOR).
  if (String(pin.user) !== me) {
    return res.status(403).json({ message: 'Not your pin' });
  }

  await pin.deleteOne();
  res.json({ ok: true, id: String(pin._id) });
});

export default router;
