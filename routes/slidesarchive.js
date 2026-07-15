// ===== CONVENE BACKEND: routes/slidesarchive.js =====
// Slides Archive — a single browsable archive of every "slides" material uploaded
// across an event's whole program (distinct from per-session Materials, which are
// scoped to one session at a time). It reads the existing SessionMaterial
// collection, keeps only kind 'slides', resolves each material's owning session
// title, and returns the set sorted by session title then slide title. An
// optional `q` query does a case-insensitive contains match over both the slide
// title and the session title. There is no new model — this is a read-only
// projection over SessionMaterial.
import express from 'express';
import mongoose from 'mongoose';
import SessionMaterial from '../models/SessionMaterial.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an archived slide deck for the client. `sessionTitle` is the resolved
// title of the owning session (or a neutral fallback if the session is gone).
const slidesArchiveView = (m) => ({
  id: String(m._id),
  title: m.title,
  sessionTitle: m.session && m.session.title ? m.session.title : 'Session',
  url: m.url
});

// GET /?event=<id>&q=<opt>
// Returns every 'slides' material in the event, each annotated with its owning
// session's title, sorted by session title then slide title, optionally filtered
// by a case-insensitive contains match over slide title or session title.
router.get('/', async (req, res) => {
  const { event, q } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Reads of member-generated content are gated on event membership — only
  // attendees of this event may browse its slides archive.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to browse its slides archive' });
  }

  const materials = await SessionMaterial.find({ event, kind: 'slides' })
    .populate('session', 'title')
    .lean();

  let rows = materials.map(slidesArchiveView);

  // Optional search: case-insensitive contains over the slide title and the
  // resolved session title. Done in-memory after projection so the resolved
  // session title participates in the match.
  if (q && q.trim()) {
    const needle = q.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.title.toLowerCase().includes(needle) ||
        r.sessionTitle.toLowerCase().includes(needle)
    );
  }

  // Sorted by session, then by slide title within a session, for a stable,
  // grouped reading order in the archive.
  rows.sort(
    (a, b) =>
      a.sessionTitle.localeCompare(b.sessionTitle) || a.title.localeCompare(b.title)
  );

  res.json(rows);
});

export default router;
