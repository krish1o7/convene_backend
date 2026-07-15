// ===== CONVENE BACKEND: routes/editorspicks.js =====
// Editors' Picks — organizer-curated "don't miss today" recommendations for an
// event. Organizers hand-pick the best of each day (a key session, a sponsor, a
// social, or a practical tip); attendees browse the list and save the ones they
// want to come back to. Each pick comes back annotated for the signed-in user
// with how many people saved it and whether they've saved it themselves. Saving
// is a toggleable set, so it's idempotent per direction and counts each person
// exactly once. Posting a pick is gated to organizers of the event (via
// EventMembership role 'organizer'); browsing and saving require membership of
// the event, since picks are member-generated event content.
import express from 'express';
import mongoose from 'mongoose';
import EditorsPick from '../models/EditorsPick.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['session', 'sponsor', 'social', 'tip'];

// Shape a pick for the client, annotated for the signed-in user.
const pickView = (p, me) => ({
  id: String(p._id),
  title: p.title,
  blurb: p.blurb || '',
  kind: p.kind,
  refLabel: p.refLabel || '',
  day: p.day || 'any',
  savedCount: (p.savedBy || []).length,
  saved: (p.savedBy || []).some((u) => String(u) === me),
  createdAt: p.createdAt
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

// Today's date as YYYY-MM-DD (UTC), used to float today's picks to the top.
const todayKey = () => new Date().toISOString().slice(0, 10);

// GET /?event=  — an event's picks, with today's picks first (then 'any', then
// other days), newest first within each group. Requires event membership, since
// picks are member-generated event content.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its picks.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see editors\' picks' });
  }

  const picks = await EditorsPick.find({ event }).sort({ createdAt: -1 });
  const today = todayKey();

  // Rank: today's picks first, then evergreen ('any'), then everything else;
  // ties broken by newest. This keeps "Today's picks" honest at the top, and
  // falls back gracefully when nothing is dated for today.
  const rank = (d) => (d === today ? 0 : d === 'any' ? 1 : 2);
  const shaped = picks
    .map((p) => pickView(p, me))
    .sort((a, b) =>
      rank(a.day) - rank(b.day) ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, title, blurb, kind, refLabel, day}  — curate a pick. Organizer
// only (gated via EventMembership role 'organizer').
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, title, blurb, kind, refLabel, day } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Pick title required' });

  // Authorization: only organizers of this event may curate picks.
  if (!(await isOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Only organizers can add editors\' picks' });
  }

  const safeKind = KINDS.includes(kind) ? kind : 'session';
  const safeDay = day && String(day).trim() ? String(day).trim() : 'any';

  const pick = await EditorsPick.create({
    event,
    title: title.trim(),
    blurb: (blurb || '').trim(),
    kind: safeKind,
    refLabel: (refLabel || '').trim(),
    day: safeDay,
    savedBy: []
  });

  res.json(pickView(pick, me));
});

// POST /:id/save  — toggle saving a pick (idempotent per direction). Requires
// event membership.
router.post('/:id/save', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid pick' });
  }
  const pick = await EditorsPick.findById(req.params.id);
  if (!pick) return res.status(404).json({ message: 'Pick not found' });

  // Authorization: only attendees of the pick's event may save it.
  const member = await EventMembership.findOne({ user: req.user._id, event: pick.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to save editors\' picks' });
  }

  const already = pick.savedBy.some((u) => String(u) === me);
  if (already) {
    // Un-save atomically.
    const updated = await EditorsPick.findByIdAndUpdate(
      pick._id,
      { $pull: { savedBy: req.user._id } },
      { new: true }
    );
    return res.json(pickView(updated, me));
  }

  // Save atomically — $addToSet keeps the set idempotent under concurrent saves.
  const saved = await EditorsPick.findByIdAndUpdate(
    pick._id,
    { $addToSet: { savedBy: req.user._id } },
    { new: true }
  );
  res.json(pickView(saved, me));
});

export default router;
