// ===== CONVENE BACKEND: routes/eventstats.js =====
// Event Stats — a live, read-only "by the numbers" dashboard for an event. It
// computes real counts from existing collections (sessions, speakers, sponsors,
// posters, tracks, and joined members) at request time, so the numbers always
// reflect the current program rather than a cached snapshot. It also derives a
// couple of fun facts — the busiest track by session count and the average
// session length — so the dashboard reads like an event recap, not just a table.
// Everything here is a read of event-scoped content, so callers must have joined
// the event (EventMembership), matching how the rest of the app gates member
// content. There are no writes: nothing here mutates shared state.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import Sponsor from '../models/Sponsor.js';
import Poster from '../models/Poster.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Round to one decimal place for derived averages, without trailing-zero noise.
const roundOne = (n) => Math.round(n * 10) / 10;

// GET /?event=  — the event's live counts plus a couple of derived facts. This is
// a pure read over event-scoped content, so the caller must have joined the event.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may read its stats (the dashboard
  // aggregates event-scoped, member-generated content).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its stats' });
  }

  // Pull the event's program once and derive every session-based number from it,
  // so a single scan backs the totals, the distinct counts, and the fun facts.
  const sessions = await Session.find({ event })
    .select('track speakers startTime endTime')
    .lean();

  const speakerSet = new Set();
  const trackCounts = new Map();
  let totalDurationMin = 0;
  let durationSamples = 0;

  for (const s of sessions) {
    for (const name of s.speakers || []) {
      const trimmed = String(name).trim();
      if (trimmed) speakerSet.add(trimmed.toLowerCase());
    }
    const track = String(s.track || '').trim();
    if (track) trackCounts.set(track, (trackCounts.get(track) || 0) + 1);

    if (s.startTime && s.endTime) {
      const mins = (new Date(s.endTime) - new Date(s.startTime)) / 60000;
      if (mins > 0) {
        totalDurationMin += mins;
        durationSamples += 1;
      }
    }
  }

  // Busiest track by session count (ties broken alphabetically for a stable
  // answer, since there's no other meaningful ordering between equal tracks).
  let busiestTrack = '';
  let busiestTrackCount = 0;
  for (const [track, count] of trackCounts) {
    if (count > busiestTrackCount || (count === busiestTrackCount && track < busiestTrack)) {
      busiestTrack = track;
      busiestTrackCount = count;
    }
  }

  const [sponsorCount, posterCount, memberCount] = await Promise.all([
    Sponsor.countDocuments({ event }),
    Poster.countDocuments({ event }),
    EventMembership.countDocuments({ event })
  ]);

  const avgSessionMin = durationSamples
    ? roundOne(totalDurationMin / durationSamples)
    : 0;

  res.json({
    // Headline counts, each computed live from the current data.
    sessionCount: sessions.length,
    speakerCount: speakerSet.size,
    sponsorCount,
    posterCount,
    trackCount: trackCounts.size,
    memberCount,
    // Derived fun facts for the "by the numbers" note.
    busiestTrack,
    busiestTrackCount,
    avgSessionMin
  });
});

export default router;
