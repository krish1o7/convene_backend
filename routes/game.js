// ===== CONVENE BACKEND: routes/game.js =====
// Lightweight gamification. Points are an append-only ledger (models/Points.js),
// so a user's total is always the sum of their rows and the leaderboard is a
// single aggregation. Three surfaces: award (write a row), me (my total + recent
// awards), leaderboard (top users by summed points, with names).
import express from 'express';
import mongoose from 'mongoose';
import Points from '../models/Points.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Coerce an optional ?event= / body.event into an ObjectId or null. An empty
// string must become null (not a cast error), so a global award still works.
const eventOf = (v) => (v && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(v) : null);

// Award points to the signed-in user. Writes one ledger row and returns the new
// total so the client can update without a second round-trip.
router.post('/award', async (req, res) => {
  const me = req.user._id;
  const { event = null, points, reason } = req.body || {};
  const amount = Number(points);
  if (!Number.isFinite(amount) || amount === 0) return res.status(400).json({ message: 'points must be a non-zero number' });
  if (!reason || !String(reason).trim()) return res.status(400).json({ message: 'reason is required' });

  const eventId = eventOf(event);
  const award = await Points.create({ user: me, event: eventId, points: amount, reason: String(reason).trim() });

  const match = { user: me };
  if (eventId) match.event = eventId;
  const agg = await Points.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$points' } } }]);
  const total = agg.length ? agg[0].total : 0;

  // A gentle confetti nudge — suppressed automatically if the user muted system.
  await createNotification(me, {
    eventId,
    title: `+${amount} points`,
    body: award.reason,
    category: 'system',
    sourceType: 'points',
    sourceId: String(award._id)
  });

  res.json({ awarded: amount, reason: award.reason, total });
});

// My standing: total points plus the most recent awards (the activity feed).
router.get('/me', async (req, res) => {
  const me = req.user._id;
  const eventId = eventOf(req.query.event);

  const match = { user: me };
  if (eventId) match.event = eventId;

  const [agg, recent] = await Promise.all([
    Points.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: '$points' } } }]),
    Points.find(match).sort({ createdAt: -1 }).limit(20)
  ]);

  res.json({
    total: agg.length ? agg[0].total : 0,
    recent: recent.map((r) => ({
      id: String(r._id),
      points: r.points,
      reason: r.reason,
      createdAt: r.createdAt
    }))
  });
});

// Top users by summed points, joined to their name. My rank is included so the
// client can show "you're #N" even if I'm off the visible board.
router.get('/leaderboard', async (req, res) => {
  const me = String(req.user._id);
  const eventId = eventOf(req.query.event);

  const match = {};
  if (eventId) match.event = eventId;

  const rows = await Points.aggregate([
    { $match: match },
    { $group: { _id: '$user', points: { $sum: '$points' } } },
    { $sort: { points: -1, _id: 1 } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $project: { _id: 0, userId: '$_id', name: '$user.name', points: 1 } }
  ]);

  const ranked = rows.map((r, i) => ({
    rank: i + 1,
    userId: String(r.userId),
    name: r.name,
    points: r.points,
    isMe: String(r.userId) === me
  }));

  const myRow = ranked.find((r) => r.isMe) || null;

  res.json({
    leaderboard: ranked.slice(0, 50),
    myRank: myRow ? myRow.rank : null,
    myPoints: myRow ? myRow.points : 0
  });
});

export default router;
