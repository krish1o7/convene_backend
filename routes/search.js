// ===== CONVENE BACKEND: routes/search.js =====
// Unified, scoped search across the three things people hunt for at a conference:
// sessions, people, and sponsors. One round-trip powers an as-you-type search box.
// Everything is scoped to the active event and matched with a case-insensitive,
// regex that is escaped so user input can't break the query.
import express from 'express';
import Session from '../models/Session.js';
import User from '../models/User.js';
import Sponsor from '../models/Sponsor.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const LIMIT = 10;

// Escape regex metacharacters so a query like "C++" or "(keynote)" is literal.
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /?event=<id>&q=<text>
// -> { sessions:[...], people:[...], sponsors:[...] }
router.get('/', async (req, res) => {
  const { event = null, q = '' } = req.query;
  const term = String(q).trim();

  // An empty query returns empty buckets — the client shows a prompt instead.
  if (!term) return res.json({ sessions: [], people: [], sponsors: [] });

  const rx = new RegExp(escapeRegex(term), 'i');
  const eventFilter = event ? { event } : {};

  const [sessions, people, sponsors] = await Promise.all([
    Session.find({
      ...eventFilter,
      $or: [{ title: rx }, { tags: rx }, { track: rx }]
    }).limit(LIMIT),

    // People aren't event-scoped in the schema, so we match across the directory.
    // Exclude the searcher themselves.
    User.find({
      _id: { $ne: req.user._id },
      $or: [{ name: rx }, { headline: rx }, { affiliation: rx }]
    }).limit(LIMIT),

    Sponsor.find({
      ...eventFilter,
      companyName: rx
    }).limit(LIMIT)
  ]);

  res.json({
    sessions: sessions.map((s) => ({
      id: String(s._id),
      title: s.title,
      track: s.track || '',
      room: s.room || '',
      tags: s.tags || [],
      startTime: s.startTime
    })),
    people: people.map((u) => ({
      id: String(u._id),
      name: u.name,
      headline: u.headline || '',
      affiliation: u.affiliation || ''
    })),
    sponsors: sponsors.map((sp) => ({
      id: String(sp._id),
      companyName: sp.companyName,
      tier: sp.tier || 'exhibitor',
      description: sp.description || ''
    }))
  });
});

export default router;
