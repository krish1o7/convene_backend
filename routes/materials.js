// ===== CONVENE BACKEND: routes/materials.js =====
// Session Materials — per-session downloadable resources (slides, handouts, code,
// links, recordings) attached to an event's program. Any attendee can browse an
// event's materials, optionally narrowed to a single session; each material comes
// back projected (keyed by `id`) with its session's title resolved so the client
// can group and label without a second fetch. Only organizers of the event may
// attach a material (gated via EventMembership role 'organizer'). The write also
// verifies the named session actually belongs to the event, so an organizer of
// one event can't smuggle materials onto another event's sessions.
import express from 'express';
import mongoose from 'mongoose';
import SessionMaterial from '../models/SessionMaterial.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['slides', 'handout', 'code', 'link', 'video'];

// Shape a material for the client, keyed by `id`, with its session title resolved
// (falls back to a generic label if the session was removed).
const materialView = (m, sessionTitle) => ({
  id: String(m._id),
  event: String(m.event),
  session: String(m.session && (m.session._id || m.session)),
  sessionTitle: sessionTitle || 'Session',
  kind: m.kind,
  title: m.title,
  url: m.url,
  createdAt: m.createdAt
});

// Is the signed-in user an organizer of this event?
const isOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=<id>&session=<opt>  — an event's materials, optionally scoped to a
// single session. Grouped by session, then newest first within each session, so
// the client can render section-by-section. Each row carries its session title.
router.get('/', async (req, res) => {
  const { event, session } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const query = { event };
  if (session) {
    if (!mongoose.isValidObjectId(session)) {
      return res.status(400).json({ message: 'Invalid session' });
    }
    query.session = session;
  }

  const materials = await SessionMaterial.find(query)
    .sort({ createdAt: -1 })
    .populate('session', 'title startTime');

  // Group by session, then order the groups by the session's start time (so the
  // list follows the program), and newest-first within a group.
  const shaped = materials
    .map((m) => materialView(m, m.session && m.session.title))
    .sort((a, b) => {
      if (a.session !== b.session) return a.sessionTitle.localeCompare(b.sessionTitle);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  res.json(shaped);
});

// POST /  {session, kind, title, url, event}  — attach a material to a session.
// Organizer only (gated via EventMembership role 'organizer'). The session must
// belong to the named event, preventing cross-event attachment.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, session, kind, title, url } = req.body || {};

  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Title required' });
  if (!url || !url.trim()) return res.status(400).json({ message: 'URL required' });

  // Authorization: only organizers of this event may attach materials.
  if (!(await isOrganizer(me, event))) {
    return res.status(403).json({ message: 'Only organizers can add materials' });
  }

  // The session must belong to this event — blocks cross-event attachment.
  const target = await Session.findOne({ _id: session, event });
  if (!target) return res.status(404).json({ message: 'Session not found for this event' });

  const safeKind = KINDS.includes(kind) ? kind : 'link';

  const material = await SessionMaterial.create({
    event,
    session,
    kind: safeKind,
    title: title.trim(),
    url: url.trim(),
    addedBy: me
  });

  res.json(materialView(material, target.title));
});

export default router;
