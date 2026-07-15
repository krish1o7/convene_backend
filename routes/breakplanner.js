// ===== CONVENE BACKEND: routes/breakplanner.js =====
// Break Planner — suggests smart break windows in an attendee's day so they don't
// burn out. The suggestions are computed deterministically from the gaps between
// the attendee's own saved sessions for the active event: every gap long enough
// to be useful becomes a suggested break, and its kind (coffee/lunch/rest/walk)
// is derived from the gap's length and the time of day. None of this is stored —
// it's recomputed on each read so it always reflects the latest agenda. What IS
// stored is the attendee ticking a break as taken (BreakPlannerDone, owner-only),
// projected back onto each suggested break as a `done` flag.
import express from 'express';
import mongoose from 'mongoose';
import SavedSession from '../models/SavedSession.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import BreakPlannerDone from '../models/BreakPlannerDone.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// A gap shorter than this isn't worth suggesting a break for.
const BREAKPLANNER_MIN_GAP_MIN = 20;
// A gap longer than this is free time, not a between-sessions break.
const BREAKPLANNER_MAX_GAP_MIN = 240;
const BREAKPLANNER_KINDS = ['coffee', 'lunch', 'rest', 'walk'];

// A stable identifier for a gap, so a "taken" tick can be matched back to it on
// the next read. Derived only from the two timestamps, so it's deterministic.
const breakPlannerSlotKey = (start, end) =>
  `${new Date(start).getTime()}-${new Date(end).getTime()}`;

// Decide the kind of break for a gap, deterministically, from its length and the
// local-ish hour it starts at. A midday gap reads as lunch; a long gap as rest;
// a short one as coffee; otherwise a walk.
const breakPlannerKind = (start, gapMinutes) => {
  const hour = new Date(start).getUTCHours();
  if (hour >= 11 && hour < 14 && gapMinutes >= 45) return 'lunch';
  if (gapMinutes >= 90) return 'rest';
  if (gapMinutes <= 35) return 'coffee';
  return 'walk';
};

// A gentle, deterministic label for each kind.
const breakPlannerLabel = (kind, gapMinutes) => {
  const mins = Math.round(gapMinutes);
  switch (kind) {
    case 'lunch': return `Step away for lunch — you have ${mins} min`;
    case 'rest':  return `A longer ${mins}-min lull — find a quiet spot and recharge`;
    case 'coffee': return `Grab a coffee — ${mins} min before your next session`;
    default: return `Stretch your legs for a short walk — ${mins} min free`;
  }
};

// Shape a suggested break for the client, keyed by its slotKey.
const breakPlannerView = (b) => ({
  slotKey: b.slotKey,
  start: b.start,
  end: b.end,
  kind: b.kind,
  label: b.label,
  done: b.done
});

// GET /?event=  — the signed-in user's suggested breaks for an event, computed
// from the gaps between their saved sessions, each annotated with whether they've
// ticked it as taken. Reading member-generated agenda data requires membership.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read their planner for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to plan your breaks' });
  }

  // The user's saved sessions for this event, in chronological order. Saved
  // rows can reference sessions from any event, so we filter by the populated
  // session's event before pairing them up.
  const saved = await SavedSession.find({ user: me }).populate('session');
  const sessions = saved
    .map((s) => s.session)
    .filter((s) => s && String(s.event) === String(event) && s.startTime && s.endTime)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // Which slots has this user already ticked as taken?
  const done = await BreakPlannerDone.find({ user: me, event });
  const doneKeys = new Set(done.map((d) => d.slotKey));

  // Walk consecutive saved sessions and turn each useful gap into a break.
  const breaks = [];
  for (let i = 0; i < sessions.length - 1; i++) {
    const gapStart = new Date(sessions[i].endTime);
    const gapEnd = new Date(sessions[i + 1].startTime);
    const gapMinutes = (gapEnd - gapStart) / 60000;
    if (gapMinutes < BREAKPLANNER_MIN_GAP_MIN || gapMinutes > BREAKPLANNER_MAX_GAP_MIN) continue;

    const kind = breakPlannerKind(gapStart, gapMinutes);
    const slotKey = breakPlannerSlotKey(gapStart, gapEnd);
    breaks.push({
      slotKey,
      start: gapStart,
      end: gapEnd,
      kind: BREAKPLANNER_KINDS.includes(kind) ? kind : 'walk',
      label: breakPlannerLabel(kind, gapMinutes),
      done: doneKeys.has(slotKey)
    });
  }

  res.json(breaks.map(breakPlannerView));
});

// POST /done  {event, slotKey}  — tick a suggested break as taken. Owner-private:
// the row is keyed to the signed-in user, and the upsert keeps it idempotent.
router.post('/done', async (req, res) => {
  const me = req.user._id;
  const { event, slotKey } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!slotKey || !String(slotKey).trim()) {
    return res.status(400).json({ message: 'slotKey required' });
  }

  // Authorization: only attendees of the event may tick their breaks.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to plan your breaks' });
  }

  const key = String(slotKey).trim();

  // Atomic upsert so a double-tap counts the break exactly once (owner-scoped).
  await BreakPlannerDone.findOneAndUpdate(
    { user: me, event, slotKey: key },
    { $setOnInsert: { user: me, event, slotKey: key } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({ ok: true, slotKey: key, done: true });
});

// DELETE /done?event=&slotKey=  — untick a break (owner-scoped removal).
router.delete('/done', async (req, res) => {
  const me = req.user._id;
  const { event, slotKey } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!slotKey || !String(slotKey).trim()) {
    return res.status(400).json({ message: 'slotKey required' });
  }

  const key = String(slotKey).trim();
  await BreakPlannerDone.deleteOne({ user: me, event, slotKey: key });
  res.json({ ok: true, slotKey: key, done: false });
});

export default router;
