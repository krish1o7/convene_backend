// ===== CONVENE BACKEND: routes/ratings.js =====
// Session ratings & reviews. Reuses the existing Feedback model
// ({ user, session, rating, comment }). Attendees see a leaderboard of an
// event's sessions ranked by average rating, then drill into one session's
// reviews. Reviews are anonymized — the responding user is never exposed.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import Feedback from '../models/Feedback.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Per-session rating rollups for an event: average rating + number of ratings
// for each of the event's sessions, sorted by average descending (then by count
// so well-reviewed sessions rank above lightly-rated ones at the same average).
// Sessions with no ratings yet are included with avgRating 0 / count 0.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event is required' });
  }

  const sessions = await Session.find({ event }).select('title').lean();
  if (sessions.length === 0) return res.json([]);

  const sessionIds = sessions.map((s) => s._id);
  const rollups = await Feedback.aggregate([
    { $match: { session: { $in: sessionIds }, rating: { $gte: 1 } } },
    { $group: { _id: '$session', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);

  const byId = new Map(rollups.map((r) => [String(r._id), r]));
  const result = sessions
    .map((s) => {
      const r = byId.get(String(s._id));
      return {
        sessionId: String(s._id),
        title: s.title,
        avgRating: r ? Math.round(r.avgRating * 100) / 100 : 0,
        count: r ? r.count : 0
      };
    })
    .sort((a, b) => b.avgRating - a.avgRating || b.count - a.count || a.title.localeCompare(b.title));

  res.json(result);
});

// One session's individual reviews, anonymized (rating + comment only). Empty
// comments are dropped so the list reads as written reviews; newest first.
router.get('/session/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid session id' });
  }

  const reviews = await Feedback.find({ session: req.params.id, rating: { $gte: 1 } })
    .select('rating comment createdAt')
    .sort({ createdAt: -1 })
    .lean();

  res.json(
    reviews.map((r) => ({
      rating: r.rating,
      comment: (r.comment || '').trim()
    }))
  );
});

export default router;
