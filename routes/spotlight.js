// ===== CONVENE BACKEND: routes/spotlight.js =====
// Speaker Spotlight — a rotating "speaker of the day" for an event. Organizers
// curate a small ordered rotation; attendees see one featured speaker (matched
// on today's date, or an evergreen 'any' pick, or — failing both — the first by
// order) plus the speakers coming up next. This is member-generated event
// content, so reads are gated on EventMembership: you must have joined the event
// to view its spotlight. The response is projected straight through keyed by
// `id` (there is no per-attendee state to annotate).
import express from 'express';
import mongoose from 'mongoose';
import SpotlightSpeaker from '../models/SpotlightSpeaker.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a spotlight entry for the client, keyed by `id`.
const spotlightView = (s) => ({
  id: String(s._id),
  name: s.name,
  affiliation: s.affiliation || '',
  talkTitle: s.talkTitle || '',
  bio: s.bio || '',
  funFact: s.funFact || '',
  day: s.day || 'any',
  order: typeof s.order === 'number' ? s.order : 0,
  createdAt: s.createdAt
});

// Today's date as a YYYY-MM-DD string, in UTC, derived from server time so the
// rotation advances without trusting any client clock.
const todayKey = () => new Date().toISOString().slice(0, 10);

// GET /api/spotlight?event=<id>
// Returns { featured, upcoming } where:
//   featured = the spotlight for today (a `day` matching today's YYYY-MM-DD),
//              else an evergreen 'any' pick, else the first entry by order.
//   upcoming = the rest of the rotation (excluding the featured entry), in order.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: spotlights are member-generated event content; only attendees
  // of the event may read its rotation.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the speaker spotlight' });
  }

  const speakers = await SpotlightSpeaker.find({ event }).sort({ order: 1, createdAt: 1 });
  if (speakers.length === 0) {
    return res.json({ featured: null, upcoming: [] });
  }

  // Pick today's featured speaker: an exact date match wins, then an evergreen
  // 'any' pick, then — so the spotlight is never empty — the first by order.
  const today = todayKey();
  const featured =
    speakers.find((s) => s.day === today) ||
    speakers.find((s) => s.day === 'any') ||
    speakers[0];

  const upcoming = speakers
    .filter((s) => String(s._id) !== String(featured._id))
    .map(spotlightView);

  res.json({ featured: spotlightView(featured), upcoming });
});

export default router;
