// ===== CONVENE BACKEND: routes/speakers.js =====
// Read-only speaker directory derived from an event's Sessions (no new model).
// A "speaker" is a distinct name appearing in any session's `speakers` array.
import express from 'express';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// GET /api/speakers?event=<id>
// Aggregates distinct speaker names across the event's sessions. Each speaker
// carries the list of talks they give and the union of those talks' tags.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event is required' });

  const sessions = await Session.find({ event }).sort({ startTime: 1 });

  // name -> { name, sessions[], tagSet }
  const byName = new Map();
  for (const s of sessions) {
    for (const raw of s.speakers || []) {
      const name = String(raw).trim();
      if (!name) continue;
      if (!byName.has(name)) byName.set(name, { name, sessions: [], tagSet: new Set() });
      const entry = byName.get(name);
      entry.sessions.push({
        id: String(s._id),
        title: s.title,
        startTime: s.startTime,
        room: s.room || ''
      });
      for (const t of s.tags || []) if (t) entry.tagSet.add(String(t));
    }
  }

  const speakers = [...byName.values()]
    .map((e) => ({ name: e.name, sessions: e.sessions, tags: [...e.tagSet] }))
    .sort((a, b) => a.name.localeCompare(b.name));

  res.json(speakers);
});

// GET /api/speakers/sessions?event=<id>&name=<speaker>
// Optional helper: the sessions for one speaker (or all, sorted) within an event.
router.get('/sessions', async (req, res) => {
  const { event, name } = req.query;
  if (!event) return res.status(400).json({ message: 'event is required' });

  const query = { event };
  if (name) query.speakers = name;

  const sessions = await Session.find(query).sort({ startTime: 1 });
  res.json(
    sessions.map((s) => ({
      id: String(s._id),
      title: s.title,
      startTime: s.startTime,
      room: s.room || '',
      track: s.track || '',
      tags: s.tags || [],
      speakers: s.speakers || []
    }))
  );
});

export default router;
