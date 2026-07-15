// ===== CONVENE BACKEND: routes/pulse.js =====
// Daily Pulse — a one-tap daily sentiment + NPS check for an event, distinct from
// structured Surveys. An attendee taps a mood (1–5) and optionally an NPS score
// (0–10) once per day; tapping again overwrites today's answer (upsert). The GET
// returns the signed-in user's response for today (if any) plus a live aggregate
// across all responses: today's average mood and response count, and a rough NPS
// summary (promoters/passives/detractors and the resulting NPS score). Both the
// read and the write require EventMembership — the aggregate is member-generated
// content, so only attendees of the event may see or contribute to it.
import express from 'express';
import mongoose from 'mongoose';
import PulseResponse from '../models/PulseResponse.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Today's calendar day as 'YYYY-MM-DD' (server-local), used to scope "today" and
// as the upsert key alongside user + event.
const today = () => new Date().toISOString().slice(0, 10);

// Shape a single response for the client, keyed by `id`. Returns null when the
// attendee hasn't pulsed today yet.
const responseView = (r) =>
  r
    ? {
        id: String(r._id),
        day: r.day,
        mood: r.mood,
        nps: r.nps === undefined || r.nps === null ? null : r.nps,
        createdAt: r.createdAt
      }
    : null;

// Roll today's responses (for average mood + count) and all NPS scores (for the
// rough NPS summary) into a single projected aggregate.
const aggregateView = (todays, npsScores) => {
  const moodCount = todays.length;
  const moodSum = todays.reduce((acc, r) => acc + (r.mood || 0), 0);
  const avgMood = moodCount > 0 ? moodSum / moodCount : 0;

  const promoters = npsScores.filter((n) => n >= 9).length;
  const passives = npsScores.filter((n) => n >= 7 && n <= 8).length;
  const detractors = npsScores.filter((n) => n <= 6).length;
  const npsCount = npsScores.length;
  // Net Promoter Score: (% promoters − % detractors), rounded, in [−100, 100].
  const nps =
    npsCount > 0 ? Math.round(((promoters - detractors) / npsCount) * 100) : 0;

  return {
    day: today(),
    avgMood: Math.round(avgMood * 10) / 10,
    moodCount,
    npsCount,
    promoters,
    passives,
    detractors,
    nps
  };
};

// GET /?event=  — the signed-in user's response for today (if any) plus the live
// aggregate. Reads of this member-generated sentiment require EventMembership of
// the event.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its pulse.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the daily pulse' });
  }

  const day = today();
  const [mine, todays, npsDocs] = await Promise.all([
    PulseResponse.findOne({ user: me, event, day }),
    PulseResponse.find({ event, day }),
    PulseResponse.find({ event, nps: { $ne: null } }, 'nps')
  ]);

  const npsScores = npsDocs
    .map((d) => d.nps)
    .filter((n) => typeof n === 'number');

  res.json({
    mine: responseView(mine),
    aggregate: aggregateView(todays, npsScores)
  });
});

// POST /  {mood, nps, event}  — upsert the signed-in user's response for today.
// Requires EventMembership (the pulse contributes to shared, event-scoped state).
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, mood, nps } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const m = Number(mood);
  if (!Number.isFinite(m) || m < 1 || m > 5) {
    return res.status(400).json({ message: 'Mood must be 1–5' });
  }

  // NPS is optional; when present it must be a whole number in [0, 10].
  let safeNps = null;
  if (nps !== undefined && nps !== null && nps !== '') {
    const n = Number(nps);
    if (!Number.isFinite(n) || n < 0 || n > 10) {
      return res.status(400).json({ message: 'NPS must be 0–10' });
    }
    safeNps = Math.round(n);
  }

  // Authorization: only attendees of the event may pulse it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to submit your pulse' });
  }

  const day = today();
  // Upsert today's response in one atomic operation, keyed by the unique
  // (user, event, day) index — re-tapping overwrites rather than duplicating.
  const saved = await PulseResponse.findOneAndUpdate(
    { user: me, event, day },
    { $set: { mood: Math.round(m), nps: safeNps }, $setOnInsert: { user: me, event, day } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const [todays, npsDocs] = await Promise.all([
    PulseResponse.find({ event, day }),
    PulseResponse.find({ event, nps: { $ne: null } }, 'nps')
  ]);
  const npsScores = npsDocs
    .map((d) => d.nps)
    .filter((n) => typeof n === 'number');

  res.json({
    mine: responseView(saved),
    aggregate: aggregateView(todays, npsScores)
  });
});

export default router;
