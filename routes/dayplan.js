// ===== CONVENE BACKEND: routes/dayplan.js =====
// Day Plan — auto-suggests a full day itinerary for the signed-in user from their
// interests, then lets them save it. Distinct from per-slot recommendations: this
// builds ONE ordered plan across the whole day. We read the event's Session list,
// group sessions by time slot (their start time), and for each slot pick the
// single session whose tags best overlap the user's interests. The result is an
// ordered timeline projected with id/title/room/time/score, plus whether the user
// has already saved a plan. Saving is owner-scoped and upserts in place (one saved
// plan per user per event). Reads require EventMembership so only attendees of the
// event can build a plan against its program.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import DayPlanSave from '../models/DayPlanSave.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Normalize a tag/interest for case-insensitive overlap scoring.
const dayPlanNorm = (s) => String(s || '').trim().toLowerCase();

// How many of a session's tags overlap the user's interests.
const dayPlanScore = (tags, interestSet) => {
  let score = 0;
  for (const t of tags || []) {
    if (interestSet.has(dayPlanNorm(t))) score += 1;
  }
  return score;
};

// A slot key that groups sessions sharing the same start moment.
const dayPlanSlotKey = (start) => new Date(start).toISOString();

// Shape one chosen session for the client's timeline.
const dayPlanItemView = (s, score) => ({
  id: String(s._id),
  title: s.title,
  room: s.room || '',
  track: s.track || '',
  time: s.startTime,
  endTime: s.endTime,
  score
});

// GET /?event=<id>  — build the interest-matched day plan for the signed-in user.
// Groups the event's sessions by start time and, within each slot, picks the
// session whose tags best overlap the user's interests (ties broken by earlier
// end time, then title for determinism). Also reports whether a saved plan exists.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may build a plan from its program.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to build a day plan' });
  }

  const interests = (req.user.interests || []).map(dayPlanNorm).filter(Boolean);
  const interestSet = new Set(interests);

  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();

  // Group by time slot (start moment).
  const slots = new Map();
  for (const s of sessions) {
    const key = dayPlanSlotKey(s.startTime);
    if (!slots.has(key)) slots.set(key, []);
    slots.get(key).push(s);
  }

  // For each slot, choose the best-matching session.
  const plan = [];
  for (const key of [...slots.keys()].sort()) {
    const group = slots.get(key);
    let best = null;
    let bestScore = -1;
    for (const s of group) {
      const score = dayPlanScore(s.tags, interestSet);
      if (
        score > bestScore ||
        (score === bestScore && best &&
          (new Date(s.endTime) - new Date(best.endTime) < 0 ||
            (Number(new Date(s.endTime)) === Number(new Date(best.endTime)) &&
              String(s.title) < String(best.title))))
      ) {
        best = s;
        bestScore = score;
      }
    }
    if (best) plan.push(dayPlanItemView(best, Math.max(0, bestScore)));
  }

  // The user's existing saved plan, if any (owner-private read).
  const saved = await DayPlanSave.findOne({ user: me, event });

  res.json({
    plan,
    interestCount: interests.length,
    saved: !!saved,
    savedSessionIds: saved ? (saved.sessionIds || []).map((id) => String(id)) : []
  });
});

// POST /save  {event, sessionIds}  — save (owner upsert) the attendee's chosen
// day plan. One plan per (user, event): re-saving replaces the prior selection.
router.post('/save', async (req, res) => {
  const me = req.user._id;
  const { event, sessionIds } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may save a plan for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to save a day plan' });
  }

  // Keep only valid session ids that actually belong to this event.
  const requested = Array.isArray(sessionIds) ? sessionIds : [];
  const validIds = requested.filter((id) => mongoose.isValidObjectId(id));
  const owned = await Session.find({ event, _id: { $in: validIds } }).select('_id').lean();
  const ownedSet = new Set(owned.map((s) => String(s._id)));
  // Preserve the client's order, dropping ids that aren't sessions in this event.
  const finalIds = validIds.filter((id) => ownedSet.has(String(id)));

  // Owner upsert: one saved plan per (user, event).
  const saved = await DayPlanSave.findOneAndUpdate(
    { user: me, event },
    { $set: { sessionIds: finalIds } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json({
    id: String(saved._id),
    event: String(saved.event),
    sessionIds: (saved.sessionIds || []).map((id) => String(id)),
    saved: true,
    updatedAt: saved.updatedAt
  });
});

export default router;
