// ===== CONVENE BACKEND: routes/talkpicks.js =====
// Talk Picks — collaborative "because you saved X" talk recommendations,
// distinct from the interest-tag recommender. The picks are computed purely
// from existing Session + SavedSession data: starting from the sessions the
// signed-in user has saved, we find OTHER sessions in the same event that share
// the most tags with what they've saved, and recommend them with a
// "because you saved <title>" reason. There is no precomputed feed — everything
// is derived at read time, so there's no Math.random()/Date.now()
// non-determinism in the ranking. The only durable state is a per-user set of
// dismissed picks (owner-scoped, private) so a recommendation can be hidden.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import SavedSession from '../models/SavedSession.js';
import TalkPickDismissal from '../models/TalkPickDismissal.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Normalize a tag for overlap comparison (case-insensitive, trimmed).
const normTag = (t) => String(t || '').trim().toLowerCase();

// Shape a recommended session for the client, keyed by `id`, with the reason,
// the overlapping tag count as `score`, and its room/time/track.
const talkPickView = (session, reason, score, sharedTags) => ({
  id: String(session._id),
  title: session.title,
  reason,
  score,
  sharedTags,
  track: session.track || '',
  room: session.room || '',
  startTime: session.startTime,
  endTime: session.endTime
});

// GET /?event=  — recommendations for the signed-in user in an event, derived
// from their saved sessions and sorted by tag overlap (ties broken by start
// time, then title for stable ordering). Returns an empty list when the user
// hasn't saved enough to compute picks from.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: picks read the event's sessions (member-generated agenda
  // context), so require event membership before computing them.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to get talk picks' });
  }

  // The user's saved sessions in this event, with their tags/titles.
  const saved = await SavedSession.find({ user: me }).populate('session');
  const savedInEvent = saved
    .map((s) => s.session)
    .filter((s) => s && String(s.event) === String(event));

  const savedIds = new Set(savedInEvent.map((s) => String(s._id)));

  // Build the interest profile: each normalized tag -> the saved session title
  // that contributed it (used to phrase the "because you saved <title>" reason).
  // The first saved session to introduce a tag is credited for it.
  const tagSource = new Map();
  for (const s of savedInEvent) {
    for (const t of s.tags || []) {
      const key = normTag(t);
      if (key && !tagSource.has(key)) tagSource.set(key, s.title);
    }
  }

  // Not enough signal to recommend from yet.
  if (tagSource.size === 0) {
    return res.json([]);
  }

  // Sessions the user has explicitly dismissed (owner-scoped, private).
  const dismissals = await TalkPickDismissal.find({ user: me, event });
  const dismissedIds = new Set(dismissals.map((d) => String(d.session)));

  // Candidate sessions: everything in the event the user hasn't saved or hidden.
  const candidates = await Session.find({ event });

  const picks = [];
  for (const session of candidates) {
    const sid = String(session._id);
    if (savedIds.has(sid) || dismissedIds.has(sid)) continue;

    // Overlap = how many of this candidate's tags are in the user's profile.
    const seen = new Set();
    let bestSourceTitle = null;
    let score = 0;
    for (const t of session.tags || []) {
      const key = normTag(t);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (tagSource.has(key)) {
        score += 1;
        // Credit the first matching saved title for the reason line.
        if (bestSourceTitle === null) bestSourceTitle = tagSource.get(key);
      }
    }

    if (score > 0 && bestSourceTitle) {
      const sharedTags = [...seen].filter((k) => tagSource.has(k));
      picks.push(
        talkPickView(session, `Because you saved ${bestSourceTitle}`, score, sharedTags)
      );
    }
  }

  picks.sort((a, b) =>
    b.score - a.score ||
    new Date(a.startTime) - new Date(b.startTime) ||
    a.title.localeCompare(b.title)
  );

  res.json(picks);
});

// POST /:id/dismiss  — hide a recommended session from your picks. Owner-scoped
// (the dismissal is private). Uses an atomic upsert so dismissing twice is
// idempotent and never creates a duplicate.
router.post('/:id/dismiss', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid session' });
  }
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may dismiss its picks.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to manage talk picks' });
  }

  // The session must belong to this event before we record a dismissal for it.
  const session = await Session.findOne({ _id: req.params.id, event });
  if (!session) return res.status(404).json({ message: 'Session not found' });

  await TalkPickDismissal.findOneAndUpdate(
    { user: me, session: session._id },
    { $setOnInsert: { user: me, event, session: session._id } },
    { upsert: true, new: true }
  );

  res.json({ ok: true, id: String(session._id) });
});

export default router;
