// ===== CONVENE BACKEND: routes/lunchroulette.js =====
// Lunch Roulette — a fun networking icebreaker. Attendees opt in to be randomly
// grouped with others for a meal around a shared topic; once in, they see their
// assigned table, the topic, and who else is at it. The route keeps one signup
// per (user, event) and assigns each opted-in attendee to an open LunchGroup
// with room — creating a new table only when none has a free seat. Capacity is
// enforced with a single atomic findOneAndUpdate whose guard lives in the query
// (members below capacity, user not already in), so two concurrent opt-ins can
// never over-fill the same table (no read-then-write TOCTOU race). Opting out
// pulls the attendee from their table and clears their assignment.
import express from 'express';
import mongoose from 'mongoose';
import LunchGroup from '../models/LunchGroup.js';
import LunchSignup from '../models/LunchSignup.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const DEFAULT_CAPACITY = 6;
const DEFAULT_MEAL = 'Lunch — Day 1';

// Shape a group for the client, with its members resolved to id + name so the
// table can render avatars and names.
const groupView = (g) => ({
  id: String(g._id),
  mealLabel: g.mealLabel,
  topic: g.topic,
  table: g.table || '',
  capacity: g.capacity,
  members: (g.members || []).map((m) => ({
    id: String(m._id || m),
    name: m && m.name ? m.name : 'Attendee'
  })),
  memberCount: (g.members || []).length,
  createdAt: g.createdAt
});

// Shape the signed-in user's whole roulette state for an event.
const stateView = (signup, group, othersOptedIn) => ({
  optedIn: !!(signup && signup.optedIn),
  topic: signup && signup.optedIn && group ? group.topic : '',
  group: group ? groupView(group) : null,
  othersOptedIn
});

// GET /?event=  — the signed-in user's signup state, their assigned group (with
// members) if any, and a count of OTHER attendees currently opted in.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const signup = await LunchSignup.findOne({ user: me, event });

  let group = null;
  if (signup && signup.optedIn && signup.assignedGroup) {
    group = await LunchGroup.findById(signup.assignedGroup).populate('members', 'name');
  }

  // How many OTHER attendees are opted in (excludes me so the copy reads right).
  const othersOptedIn = await LunchSignup.countDocuments({
    event,
    optedIn: true,
    user: { $ne: me }
  });

  res.json(stateView(signup, group, othersOptedIn));
});

// POST /optin  {topic}  — opt the signed-in user in and assign them to an open
// table for the chosen topic, creating one only if none has a free seat.
router.post('/optin', async (req, res) => {
  const me = req.user._id;
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const topic = (req.body && req.body.topic ? String(req.body.topic) : '').trim();
  if (!topic) return res.status(400).json({ message: 'Topic required' });

  // Authorization: only attendees of this event may join its lunch roulette
  // (prevents seat-squatting across events you have not joined).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use lunch roulette' });
  }

  // If they're already opted in and seated for a matching, still-valid table,
  // just return it (idempotent re-opt-in).
  const existing = await LunchSignup.findOne({ user: me, event });
  if (existing && existing.optedIn && existing.assignedGroup) {
    const current = await LunchGroup.findById(existing.assignedGroup).populate('members', 'name');
    if (current && current.topic === topic && current.members.some((m) => String(m._id || m) === String(me))) {
      const othersOptedIn = await LunchSignup.countDocuments({ event, optedIn: true, user: { $ne: me } });
      return res.json(stateView(existing, current, othersOptedIn));
    }
    // Switching topic: pull them out of the old table first.
    if (current) {
      await LunchGroup.findByIdAndUpdate(current._id, { $pull: { members: me } });
    }
  }

  // Try to seat the attendee in an existing open table for this topic. The guard
  // lives entirely in the query — members below capacity AND user not already a
  // member — so concurrent opt-ins can't over-fill a table (no TOCTOU race).
  // We loop because a candidate found before a competing write may now be full;
  // each iteration re-queries and re-attempts atomically.
  let group = null;
  for (let attempt = 0; attempt < 5 && !group; attempt += 1) {
    const candidate = await LunchGroup.findOne({
      event,
      topic,
      members: { $ne: me },
      $expr: { $lt: [{ $size: '$members' }, '$capacity'] }
    }).sort({ createdAt: 1 });

    if (!candidate) break; // no open table — fall through to create one

    group = await LunchGroup.findOneAndUpdate(
      {
        _id: candidate._id,
        members: { $ne: me },
        $expr: { $lt: [{ $size: '$members' }, '$capacity'] }
      },
      { $addToSet: { members: me } },
      { new: true }
    );
    // group stays null if the candidate filled up under us — loop and retry.
  }

  // No open table for this topic: open a new one and seat the attendee.
  if (!group) {
    const count = await LunchGroup.countDocuments({ event, topic });
    group = await LunchGroup.create({
      event,
      mealLabel: DEFAULT_MEAL,
      topic,
      capacity: DEFAULT_CAPACITY,
      table: `Table ${count + 1}`,
      members: [me]
    });
  }

  // Record the signup (one per user+event) pointing at the assigned table.
  const signup = await LunchSignup.findOneAndUpdate(
    { user: me, event },
    { $set: { optedIn: true, assignedGroup: group._id } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  await group.populate('members', 'name');
  const othersOptedIn = await LunchSignup.countDocuments({ event, optedIn: true, user: { $ne: me } });
  res.json(stateView(signup, group, othersOptedIn));
});

// POST /optout  {event}  — remove the attendee from their table and opt them out.
router.post('/optout', async (req, res) => {
  const me = req.user._id;
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const signup = await LunchSignup.findOne({ user: me, event });

  // Pull them out of their assigned table (atomic; safe if they weren't a member).
  if (signup && signup.assignedGroup) {
    await LunchGroup.findByIdAndUpdate(signup.assignedGroup, { $pull: { members: me } });
  }

  const updated = await LunchSignup.findOneAndUpdate(
    { user: me, event },
    { $set: { optedIn: false, assignedGroup: null } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const othersOptedIn = await LunchSignup.countDocuments({ event, optedIn: true, user: { $ne: me } });
  res.json(stateView(updated, null, othersOptedIn));
});

export default router;
