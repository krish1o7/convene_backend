// ===== CONVENE BACKEND: routes/badges.js =====
// Achievements & badges — a gamification layer distinct from the points/leaderboard
// system. The badge *catalog* is static and lives right here (Early Bird, Networker,
// and friends); what we persist is only which badges a user has unlocked, in
// EarnedBadge. Reading the catalog left-joins each badge against the signed-in
// user's earned set, annotating every entry with earned:true/false and an
// earnedAt date. Claiming a badge is a demo self-claim (idempotent upsert) and
// drops the user a celebratory notification.
import express from 'express';
import mongoose from 'mongoose';
import EarnedBadge from '../models/EarnedBadge.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// The static badge catalog. Each entry is a self-contained achievement: a stable
// key, a serif-friendly title, the SF symbol the iOS grid renders, and a one-line
// "how to earn this" hint shown under the name.
const CATALOG = [
  {
    key: 'early_bird',
    title: 'Early Bird',
    symbol: 'sunrise.fill',
    detail: 'Checked in before the opening keynote.'
  },
  {
    key: 'networker',
    title: 'Networker',
    symbol: 'person.2.fill',
    detail: 'Connected with five other attendees.'
  },
  {
    key: 'curious_mind',
    title: 'Curious Mind',
    symbol: 'lightbulb.fill',
    detail: 'Asked a question in a live Q&A session.'
  },
  {
    key: 'night_owl',
    title: 'Night Owl',
    symbol: 'moon.stars.fill',
    detail: 'Joined a social event after hours.'
  },
  {
    key: 'completionist',
    title: 'Completionist',
    symbol: 'checkmark.seal.fill',
    detail: 'Attended a full track from start to finish.'
  }
];

// Shape a catalog entry for the client, annotated with the signed-in user's
// earned state. `earned` rows is a Map of badgeKey -> earnedAt Date.
const badgeView = (b, earnedMap) => {
  const earnedAt = earnedMap.get(b.key) || null;
  return {
    key: b.key,
    title: b.title,
    symbol: b.symbol,
    detail: b.detail,
    earned: !!earnedAt,
    earnedAt: earnedAt
  };
};

// GET /?event=  — the full badge catalog, each annotated with whether the
// signed-in user has earned it (and when). The order mirrors the static catalog
// so the grid is stable across requests.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const earned = await EarnedBadge.find({ user: me, event });
  const earnedMap = new Map(earned.map((e) => [e.badgeKey, e.earnedAt]));
  res.json(CATALOG.map((b) => badgeView(b, earnedMap)));
});

// POST /:key/claim  {event}  — mark a badge earned for the signed-in user (demo:
// self-claim allowed). Idempotent: re-claiming keeps the original earnedAt. On a
// fresh unlock we send a little congratulations notification.
router.post('/:key/claim', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const badge = CATALOG.find((b) => b.key === req.params.key);
  if (!badge) return res.status(404).json({ message: 'Unknown badge' });

  // Upsert the unlock — idempotent, so claiming twice doesn't move earnedAt.
  const existing = await EarnedBadge.findOne({ user: me, event, badgeKey: badge.key });
  let record = existing;
  if (!record) {
    record = await EarnedBadge.create({ user: me, event, badgeKey: badge.key });
    // Fresh unlock — celebrate it.
    await createNotification(me, {
      eventId: String(event),
      title: `Badge unlocked: ${badge.title}`,
      body: badge.detail,
      category: 'community',
      sourceType: 'badge',
      sourceId: badge.key
    });
  }

  const earnedMap = new Map([[record.badgeKey, record.earnedAt]]);
  res.json(badgeView(badge, earnedMap));
});

export default router;
