// ===== CONVENE BACKEND: routes/proceedings.js =====
// The conference proceedings: a read-only, paper-shaped view over Sessions.
// A "paper" is any session with named authors (speakers). We project Sessions
// into a lightweight paper shape so the iOS proceedings browser never has to
// know about the underlying Session schema.
import express from 'express';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Project a Session document into the paper shape consumed by the client.
const toPaper = (s) => ({
  id: s._id,
  title: s.title,
  authors: s.speakers || [],
  abstract: s.abstract || '',
  track: s.track || '',
  tags: s.tags || [],
  room: s.room || '',
  startTime: s.startTime
});

// GET /api/proceedings?event=&track=&q=
// The event's papers (sessions that have at least one author/speaker), optionally
// narrowed to a single track and/or a free-text query over title/abstract/authors.
router.get('/', async (req, res) => {
  const { event, track, q } = req.query;

  // Only sessions with named authors read as papers in the proceedings.
  const filter = { speakers: { $exists: true, $ne: [] } };
  if (event) filter.event = event;
  if (track) filter.track = track;

  if (q && q.trim()) {
    // Case-insensitive substring match across the title, abstract, and authors.
    const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { abstract: rx }, { speakers: rx }];
  }

  const sessions = await Session.find(filter).sort({ track: 1, startTime: 1, title: 1 });
  res.json(sessions.map(toPaper));
});

// GET /api/proceedings/tracks?event=
// The distinct, non-empty tracks among the event's papers — drives the filter row.
router.get('/tracks', async (req, res) => {
  const filter = { speakers: { $exists: true, $ne: [] } };
  if (req.query.event) filter.event = req.query.event;
  const tracks = await Session.distinct('track', filter);
  res.json(tracks.filter((t) => t && t.trim()).sort());
});

export default router;
