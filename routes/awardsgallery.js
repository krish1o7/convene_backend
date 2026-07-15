// ===== CONVENE BACKEND: routes/awardsgallery.js =====
// Awards Gallery — a read-only, curated gallery of an event's conference awards
// and their winners. Attendees browse honorees grouped by award category (Best
// Paper, Best Demo, …), each group sorted by year (most recent first). Entries
// are organizer-curated honoree records, not member-generated interactive
// content, but reading them still requires membership of the event so the
// gallery stays scoped to that conference's attendees.
import express from 'express';
import mongoose from 'mongoose';
import AwardWinner from '../models/AwardWinner.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an award winner for the client (projected, keyed by `id`).
const awardWinnerView = (w) => ({
  id: String(w._id),
  category: w.category,
  winnerName: w.winnerName,
  work: w.work || '',
  year: w.year,
  blurb: w.blurb || ''
});

// GET /?event=  — an event's award winners, grouped by category. Each group is
// sorted by year (newest first); groups are ordered by their most-recent year so
// the freshest categories surface first. Requires event membership.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its awards gallery.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its awards gallery' });
  }

  const winners = await AwardWinner.find({ event }).sort({ year: -1 });
  const shaped = winners.map(awardWinnerView);

  // Group by category, preserving first-seen order (which is newest-year-first
  // overall, so the freshest category leads).
  const order = [];
  const buckets = new Map();
  for (const w of shaped) {
    if (!buckets.has(w.category)) {
      buckets.set(w.category, []);
      order.push(w.category);
    }
    buckets.get(w.category).push(w);
  }

  const groups = order.map((category) => {
    const items = buckets.get(category)
      .slice()
      .sort((a, b) => b.year - a.year);
    return {
      category,
      latestYear: items.length ? items[0].year : 0,
      winners: items
    };
  });

  res.json(groups);
});

export default router;
