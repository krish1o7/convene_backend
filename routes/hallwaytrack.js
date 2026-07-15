// ===== CONVENE BACKEND: routes/hallwaytrack.js =====
// Hallway Track — find informal, unstructured hangouts happening *now* at an
// event. Attendees broadcast a live hangout (a topic + a location), others find
// the active ones and toggle joining, and the host ends their own when it wraps.
// Each hangout comes back annotated for the signed-in user (its joiner count,
// whether they've joined, and whether it's theirs). Joining is a toggleable set,
// so it's idempotent per direction and counts each person exactly once. Reads and
// writes of this member-generated content require an EventMembership for the
// event; only the host may end a hangout.
import express from 'express';
import mongoose from 'mongoose';
import HallwayHangout from '../models/HallwayHangout.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a hangout for the client, annotated for the signed-in user.
const hallwayTrackView = (h, me) => ({
  id: String(h._id),
  topic: h.topic,
  location: h.location,
  note: h.note || '',
  active: !!h.active,
  hostName: h.host && h.host.name ? h.host.name : 'Attendee',
  joinerCount: (h.joiners || []).length,
  joined: (h.joiners || []).some((u) => String(u) === me),
  isMine: String(h.host && (h.host._id || h.host)) === me,
  createdAt: h.createdAt
});

// GET /?event=  — an event's active hangouts, newest first. Reading member
// content requires membership in the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its hallway track.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see the hallway track' });
  }

  const hangouts = await HallwayHangout.find({ event, active: true })
    .sort({ createdAt: -1 })
    .populate('host', 'name');
  res.json(hangouts.map((h) => hallwayTrackView(h, me)));
});

// POST /  {event, topic, location, note}  — start a hangout. Requires membership.
// The host auto-joins their own hangout so the card reflects them.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, topic, location, note } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!topic || !topic.trim()) return res.status(400).json({ message: 'Topic required' });
  if (!location || !location.trim()) return res.status(400).json({ message: 'Location required' });

  // Authorization: only attendees of the event may start a hangout.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to start a hangout' });
  }

  const hangout = await HallwayHangout.create({
    event,
    host: req.user._id,
    topic: topic.trim(),
    location: location.trim(),
    note: (note || '').trim(),
    active: true,
    joiners: [req.user._id]
  });

  res.json(hallwayTrackView({ ...hangout.toObject(), host: req.user }, me));
});

// POST /:id/join  — toggle joining a hangout (idempotent per direction). Requires
// membership in the hangout's event. Uses an atomic update so the toggled set
// stays consistent under concurrent joins.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid hangout' });
  }
  const hangout = await HallwayHangout.findById(req.params.id);
  if (!hangout) return res.status(404).json({ message: 'Hangout not found' });
  if (!hangout.active) return res.status(400).json({ message: 'This hangout has ended' });

  // Authorization: only attendees of the hangout's event may join it.
  const member = await EventMembership.findOne({ user: req.user._id, event: hangout.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to join hangouts' });
  }

  const already = (hangout.joiners || []).some((u) => String(u) === me);
  const update = already
    ? { $pull: { joiners: req.user._id } }
    : { $addToSet: { joiners: req.user._id } };

  const updated = await HallwayHangout.findOneAndUpdate(
    { _id: hangout._id, active: true },
    update,
    { new: true }
  ).populate('host', 'name');

  if (!updated) return res.status(400).json({ message: 'This hangout has ended' });
  res.json(hallwayTrackView(updated, me));
});

// POST /:id/end  — the host ends their hangout, dropping it from the live list.
// Host only. Uses an atomic, host-scoped update.
router.post('/:id/end', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid hangout' });
  }
  const hangout = await HallwayHangout.findById(req.params.id);
  if (!hangout) return res.status(404).json({ message: 'Hangout not found' });

  // Authorization: only the host may end their own hangout (prevents IDOR).
  if (String(hangout.host) !== me) {
    return res.status(403).json({ message: 'Only the host can end this hangout' });
  }

  const updated = await HallwayHangout.findOneAndUpdate(
    { _id: hangout._id, host: req.user._id },
    { $set: { active: false } },
    { new: true }
  ).populate('host', 'name');

  if (!updated) return res.status(403).json({ message: 'Only the host can end this hangout' });
  res.json(hallwayTrackView(updated, me));
});

export default router;
