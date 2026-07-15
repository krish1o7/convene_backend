// ===== CONVENE BACKEND: routes/awards.js =====
// People's-choice award voting with live tallies. Browse an event's awards (each
// nominee annotated with its current vote count and whether the signed-in user
// picked it), and cast/switch a single vote per award. Voting is upserted so each
// user has exactly one vote per award; switching nominees while the award is open
// just updates that vote. Closed awards still expose their final tally but reject
// new or changed votes.
import express from 'express';
import mongoose from 'mongoose';
import Award from '../models/Award.js';
import AwardVote from '../models/AwardVote.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an award for the client, keyed by `id`, with each nominee annotated with
// its vote count and whether `me` voted for it. `counts` maps nomineeKey -> count;
// `myKey` is the signed-in user's pick (or null).
const awardView = (a, counts, myKey) => {
  const nominees = (a.nominees || []).map((n) => ({
    key: n.key,
    title: n.title,
    subtitle: n.subtitle || '',
    voteCount: counts[n.key] || 0,
    votedByMe: myKey === n.key
  }));
  const totalVotes = nominees.reduce((sum, n) => sum + n.voteCount, 0);
  return {
    id: String(a._id),
    name: a.name,
    description: a.description || '',
    open: !!a.open,
    nominees,
    totalVotes,
    myVote: myKey || null,
    createdAt: a.createdAt
  };
};

// GET /?event=  — the event's awards, newest first, each nominee annotated with
// its live vote count and whether the signed-in user picked it.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const awards = await Award.find({ event }).sort({ createdAt: -1 });

  // Tally all votes for these awards in one pass, plus the signed-in user's picks.
  const awardIds = awards.map((a) => a._id);
  const votes = await AwardVote.find({ award: { $in: awardIds } });

  // countsByAward: awardId -> { nomineeKey: count }; mineByAward: awardId -> key.
  const countsByAward = {};
  const mineByAward = {};
  for (const v of votes) {
    const aid = String(v.award);
    if (!countsByAward[aid]) countsByAward[aid] = {};
    countsByAward[aid][v.nomineeKey] = (countsByAward[aid][v.nomineeKey] || 0) + 1;
    if (String(v.user) === me) mineByAward[aid] = v.nomineeKey;
  }

  res.json(awards.map((a) => awardView(a, countsByAward[String(a._id)] || {}, mineByAward[String(a._id)])));
});

// POST /:id/vote  {nomineeKey}  — cast or switch the signed-in user's single vote
// in an award. Upserts so there's never more than one vote per user per award.
// Rejected if the award is closed or the nominee key isn't on the ballot.
router.post('/:id/vote', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid award' });
  }
  const { nomineeKey } = req.body || {};
  if (!nomineeKey || !String(nomineeKey).trim()) {
    return res.status(400).json({ message: 'Nominee required' });
  }

  const award = await Award.findById(req.params.id);
  if (!award) return res.status(404).json({ message: 'Award not found' });
  if (!award.open) return res.status(403).json({ message: 'Voting is closed' });

  // Authorization: only attendees of the award's event may vote. Combined with the
  // one-row-per-(award,user) upsert below, this prevents ballot stuffing by
  // non-attendees and by repeat submissions from a single account.
  const member = await EventMembership.findOne({ user: me, event: award.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote' });
  }

  const key = String(nomineeKey).trim();
  if (!(award.nominees || []).some((n) => n.key === key)) {
    return res.status(400).json({ message: 'Unknown nominee' });
  }

  // Upsert the user's single vote — switching is allowed while the award is open.
  await AwardVote.updateOne(
    { award: award._id, user: me },
    { $set: { nomineeKey: key } },
    { upsert: true }
  );

  // Recompute the tally so the client gets fresh counts in the same round-trip.
  const meStr = String(me);
  const votes = await AwardVote.find({ award: award._id });
  const counts = {};
  let myKey = null;
  for (const v of votes) {
    counts[v.nomineeKey] = (counts[v.nomineeKey] || 0) + 1;
    if (String(v.user) === meStr) myKey = v.nomineeKey;
  }

  res.json(awardView(award, counts, myKey));
});

export default router;
