// ===== CONVENE BACKEND: routes/buddy.js =====
// Buddy System — opt in to be paired with a conference buddy for an event. The
// signed-in user reads their own opt-in state (with their paired buddy's name
// and affiliation if matched, plus how many others are still waiting), opts in
// (atomically pairing with the earliest unpaired opt-in if someone is waiting),
// or opts out (which unpairs both sides and removes the opt-in). Opting in is
// gated on EventMembership so only attendees of the event can join the queue,
// and the pairing is done with a single atomic findOneAndUpdate so two
// simultaneous opt-ins can't both claim the same waiting partner.
import express from 'express';
import mongoose from 'mongoose';
import BuddyOptIn from '../models/BuddyOptIn.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape the signed-in user's buddy state for the client. `buddy` is populated
// with the partner's name and affiliation only when a match exists; `waiting`
// counts other unpaired opt-ins so a still-waiting user sees the queue depth.
const buddyView = (mine, buddyUser, waitingCount) => ({
  optedIn: !!mine,
  paired: !!(mine && mine.pairedWith),
  interests: mine ? (mine.interests || []) : [],
  buddy: buddyUser
    ? {
        id: String(buddyUser._id),
        name: buddyUser.name || 'Member',
        affiliation: buddyUser.affiliation || ''
      }
    : null,
  waitingCount: Math.max(0, waitingCount),
  createdAt: mine ? mine.createdAt : null
});

// Sanitize the interests array from a request body into trimmed, non-empty,
// de-duplicated strings (capped so a single opt-in can't carry an unbounded list).
const cleanInterests = (raw) => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const t = item.trim().slice(0, 60);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= 10) break;
  }
  return out;
};

// Count unpaired opt-ins for an event other than the signed-in user.
const countWaiting = (event, meId) =>
  BuddyOptIn.countDocuments({ event, pairedWith: null, user: { $ne: meId } });

// GET /?event=  — the signed-in user's opt-in state for an event: whether they've
// opted in, their paired buddy's name/affiliation if matched, and how many other
// attendees are still waiting for a match.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const mine = await BuddyOptIn.findOne({ user: me, event }).populate('pairedWith', 'name affiliation');
  const waiting = await countWaiting(event, me);
  res.json(buddyView(mine, mine ? mine.pairedWith : null, waiting));
});

// POST /optin  {event, interests}  — opt in for an event. If another attendee is
// already waiting, atomically claim the earliest unpaired opt-in as the buddy and
// pair both sides; otherwise enter the queue. Requires EventMembership so only
// attendees of the event can join.
router.post('/optin', async (req, res) => {
  const me = req.user._id;
  const meId = String(me);
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may opt in (prevents joining the
  // buddy queue for an event you have not joined).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to find a buddy' });
  }

  const interests = cleanInterests(req.body && req.body.interests);

  // Upsert the signed-in user's opt-in. If they were already paired, leave the
  // pairing intact and just refresh interests; otherwise ensure they're waiting.
  let mine = await BuddyOptIn.findOne({ user: me, event });
  if (mine) {
    mine.interests = interests;
    await mine.save();
  } else {
    mine = await BuddyOptIn.create({ user: me, event, interests, pairedWith: null });
  }

  // If already paired, return the existing match — opting in again is idempotent.
  if (mine.pairedWith) {
    await mine.populate('pairedWith', 'name affiliation');
    const waiting = await countWaiting(event, me);
    return res.json(buddyView(mine, mine.pairedWith, waiting));
  }

  // Atomically claim the earliest OTHER unpaired opt-in for this event as the
  // partner. The filter requires `pairedWith: null` so the update only succeeds
  // for a partner nobody else has grabbed — this closes the race where two
  // concurrent opt-ins could both match the same waiting attendee.
  const partner = await BuddyOptIn.findOneAndUpdate(
    { event, pairedWith: null, user: { $ne: me } },
    { $set: { pairedWith: me } },
    { sort: { createdAt: 1 }, new: true }
  );

  if (partner) {
    // Complete the pairing from our side, pointing at the claimed partner.
    mine = await BuddyOptIn.findOneAndUpdate(
      { _id: mine._id },
      { $set: { pairedWith: partner.user } },
      { new: true }
    ).populate('pairedWith', 'name affiliation');
  }

  const waiting = await countWaiting(event, me);
  res.json(buddyView(mine, mine ? mine.pairedWith : null, waiting));
});

// POST /optout  {event}  — opt out for an event. Unpairs both sides (the partner
// is returned to the waiting queue) and removes the signed-in user's opt-in.
router.post('/optout', async (req, res) => {
  const me = req.user._id;
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const mine = await BuddyOptIn.findOne({ user: me, event });
  if (mine && mine.pairedWith) {
    // Return our former partner to the waiting queue so they can be re-matched.
    await BuddyOptIn.updateOne(
      { user: mine.pairedWith, event },
      { $set: { pairedWith: null } }
    );
  }
  if (mine) await mine.deleteOne();

  const waiting = await countWaiting(event, me);
  res.json(buddyView(null, null, waiting));
});

export default router;
