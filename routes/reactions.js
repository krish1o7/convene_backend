// ===== CONVENE BACKEND: routes/reactions.js =====
// Live, per-session reactions. Attendees tap reaction buttons during a talk;
// each tap is a row. The summary endpoint rolls those rows up into a count per
// reaction key for a single session. Reactions are intentionally per-session
// (not per-event) — the summary reflects only the session you pass.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import Reaction from '../models/Reaction.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The reaction keys the client offers. Kept server-side so a tap can't inject
// arbitrary strings and skew the summary with junk keys.
const ALLOWED = new Set(['clap', 'heart', 'fire', 'idea', 'think']);

// Record one reaction for a session. The body carries a short emoji key.
router.post('/:sessionId', async (req, res) => {
  const { sessionId } = req.params;
  if (!mongoose.isValidObjectId(sessionId)) {
    return res.status(400).json({ message: 'Invalid session id' });
  }

  const emoji = String(req.body?.emoji || '').trim();
  if (!ALLOWED.has(emoji)) {
    return res.status(400).json({ message: 'Unknown reaction' });
  }

  const session = await Session.findById(sessionId).select('_id').lean();
  if (!session) return res.status(404).json({ message: 'Session not found' });

  await Reaction.create({ session: sessionId, user: req.user._id, emoji });
  res.status(201).json({ ok: true });
});

// Live tally of reactions for one session: a count per emoji key. Returns a
// projected list ([{ emoji, count }]) — serialized with plain field names (no
// _id), sorted by count descending so the loudest reaction leads.
router.get('/:sessionId/summary', async (req, res) => {
  const { sessionId } = req.params;
  if (!mongoose.isValidObjectId(sessionId)) {
    return res.status(400).json({ message: 'Invalid session id' });
  }

  const rollups = await Reaction.aggregate([
    { $match: { session: new mongoose.Types.ObjectId(sessionId) } },
    { $group: { _id: '$emoji', count: { $sum: 1 } } }
  ]);

  const byKey = new Map(rollups.map((r) => [r._id, r.count]));
  // Always return every allowed key (count 0 when none) so the client renders a
  // stable, complete summary even before the first tap lands.
  const result = [...ALLOWED]
    .map((emoji) => ({ emoji, count: byKey.get(emoji) || 0 }))
    .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));

  res.json(result);
});

export default router;
