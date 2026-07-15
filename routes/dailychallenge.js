// ===== CONVENE BACKEND: routes/dailychallenge.js =====
// Daily Challenge — one rotating challenge per calendar day to nudge participation
// (distinct from the multi-challenge points system). The catalog of challenges is
// static and lives in this route; "today's" challenge is chosen deterministically
// by day-of-year modulo the catalog length — NOT Math.random — so everyone at the
// event sees the same prompt on the same day and the choice is reproducible. The
// signed-in user's completion for today is read from DailyChallengeDone, and the
// response carries a count of how many other attendees completed it. Marking today
// done requires EventMembership and is idempotent (one record per user/event/day).
import express from 'express';
import mongoose from 'mongoose';
import DailyChallengeDone from '../models/DailyChallengeDone.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The static catalog of rotating daily challenges. Order is stable so the
// day-of-year index always maps to the same prompt.
const DAILY_CHALLENGE_CATALOG = [
  { title: 'Say hello to someone new', prompt: 'Introduce yourself to an attendee you have not met yet and learn one thing about their work.', icon: 'hand.wave.fill' },
  { title: 'Ask a question', prompt: 'Raise your hand and ask a question in one of today’s sessions.', icon: 'questionmark.bubble.fill' },
  { title: 'Visit a poster', prompt: 'Stop by a poster or demo and let the presenter walk you through it.', icon: 'rectangle.on.rectangle.fill' },
  { title: 'Swap contacts', prompt: 'Exchange contact details with one person you would like to stay in touch with.', icon: 'person.crop.circle.badge.plus' },
  { title: 'Try a new track', prompt: 'Attend a session in a track outside your usual area of interest.', icon: 'map.fill' },
  { title: 'Thank a speaker', prompt: 'Find a speaker after their talk and thank them for sharing their work.', icon: 'star.fill' },
  { title: 'Take a mindful break', prompt: 'Step away for ten minutes, stretch, hydrate, and reset before the next session.', icon: 'leaf.fill' }
];

// The civil date string YYYY-MM-DD for "now" (UTC-based, stable across the day).
const todayKey = () => new Date().toISOString().slice(0, 10);

// Day-of-year (1-based) for a date, used to index the catalog deterministically.
const dayOfYear = (date) => {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const now = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((now - start) / 86400000);
};

// Pick today's challenge deterministically: day-of-year modulo catalog length.
const challengeForToday = () => {
  const idx = dayOfYear(new Date()) % DAILY_CHALLENGE_CATALOG.length;
  const c = DAILY_CHALLENGE_CATALOG[idx];
  return { index: idx, title: c.title, prompt: c.prompt, icon: c.icon };
};

// GET /?event=  — today's rotating challenge for an event, annotated with whether
// the signed-in user completed it and how many OTHERS did.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Reading the community completion count is member-generated content scoped to
  // the event, so it requires membership of that event.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see the daily challenge' });
  }

  const day = todayKey();
  const challenge = challengeForToday();

  const mine = await DailyChallengeDone.findOne({ user: me, event, day });
  const totalDone = await DailyChallengeDone.countDocuments({ event, day });
  const completed = !!mine;
  // Count of OTHERS who completed it (exclude the signed-in user if they did).
  const othersDone = Math.max(0, totalDone - (completed ? 1 : 0));

  res.json({
    id: `${day}-${challenge.index}`,
    day,
    index: challenge.index,
    title: challenge.title,
    prompt: challenge.prompt,
    icon: challenge.icon,
    completed,
    othersDone
  });
});

// POST /done  {event}  — mark today's challenge done for the signed-in user.
// Requires EventMembership and is idempotent (one record per user/event/day).
router.post('/done', async (req, res) => {
  const me = req.user._id;
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may complete its daily challenge.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to complete the daily challenge' });
  }

  const day = todayKey();
  const challenge = challengeForToday();

  // Idempotent upsert: a second "done" for the same user/event/day is a no-op
  // rather than a duplicate, enforced together with the unique compound index.
  await DailyChallengeDone.findOneAndUpdate(
    { user: me, event, day },
    { $setOnInsert: { user: me, event, day } },
    { upsert: true, new: true }
  );

  const totalDone = await DailyChallengeDone.countDocuments({ event, day });
  const othersDone = Math.max(0, totalDone - 1);

  res.json({
    id: `${day}-${challenge.index}`,
    day,
    index: challenge.index,
    title: challenge.title,
    prompt: challenge.prompt,
    icon: challenge.icon,
    completed: true,
    othersDone
  });
});

export default router;
