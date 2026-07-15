// ===== CONVENE BACKEND: routes/membership.js =====
// Join the Society — a pledge-style membership for an event, with no real
// payment. An event presents a few tiers (each with a name, a display-only price
// label, and a list of benefits); an attendee "joins" one to signal support. The
// GET returns the event's tiers (each annotated with how many members joined it)
// plus the signed-in user's currently-joined tier, if any. POST /join records or
// replaces the user's join (one membership per person, per event) and requires
// EventMembership — only attendees of the event may join its society. If an event
// has no tiers yet, a default catalog is seeded once so the screen always has
// content. Joining is explicitly a demo: no charge is ever made.
import express from 'express';
import mongoose from 'mongoose';
import MembershipTier from '../models/MembershipTier.js';
import MembershipJoin from '../models/MembershipJoin.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The default society tiers, seeded the first time an event's society is opened
// and has none. Editorial content: names, display-only price labels, and perks.
const MEMBERSHIP_DEFAULT_TIERS = [
  {
    name: 'Friend',
    priceLabel: 'Free',
    benefits: [
      'Community newsletter',
      'Member-only channel access',
      'Digital membership badge'
    ],
    order: 0
  },
  {
    name: 'Member',
    priceLabel: '$45 / year',
    benefits: [
      'Everything in Friend',
      'Discounted event registration',
      'Early access to the program',
      'Voting rights in the society'
    ],
    order: 1
  },
  {
    name: 'Patron',
    priceLabel: '$120 / year',
    benefits: [
      'Everything in Member',
      'Reserved seating at keynotes',
      'Invitation to the patrons reception',
      'Name listed in the program'
    ],
    order: 2
  }
];

// Shape a tier for the client, keyed by `id`, annotated with how many members
// joined it and whether it's the signed-in user's current tier.
const membershipTierView = (t, countsByName, myTierName) => {
  const memberCount = countsByName[t.name] || 0;
  return {
    id: String(t._id),
    name: t.name,
    priceLabel: t.priceLabel || 'Free',
    benefits: t.benefits || [],
    order: t.order || 0,
    memberCount,
    joined: !!myTierName && myTierName === t.name
  };
};

// Fetch an event's tiers, lazily seeding the default catalog the first time an
// event's society has none so the screen always has something to show.
const ensureMembershipTiers = async (event) => {
  let tiers = await MembershipTier.find({ event }).sort({ order: 1, createdAt: 1 });
  if (tiers.length === 0) {
    try {
      await MembershipTier.insertMany(
        MEMBERSHIP_DEFAULT_TIERS.map((t) => ({ ...t, event }))
      );
    } catch (e) {
      // Ignore races where a concurrent request seeded first; we re-read below.
    }
    tiers = await MembershipTier.find({ event }).sort({ order: 1, createdAt: 1 });
  }
  return tiers;
};

// Build a map of tierName -> member count for an event from the join records.
const membershipCountsByName = async (event) => {
  const rows = await MembershipJoin.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(event)) } },
    { $group: { _id: '$tierName', count: { $sum: 1 } } }
  ]);
  const counts = {};
  for (const r of rows) counts[r._id] = r.count;
  return counts;
};

// GET /?event=  — the event's society tiers (each with its member count) plus the
// signed-in user's currently-joined tier name, if any.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const tiers = await ensureMembershipTiers(event);
  const countsByName = await membershipCountsByName(event);

  const myJoin = await MembershipJoin.findOne({ user: me, event });
  const myTierName = myJoin ? myJoin.tierName : null;

  res.json({
    joinedTierName: myTierName,
    totalMembers: Object.values(countsByName).reduce((a, b) => a + b, 0),
    tiers: tiers.map((t) => membershipTierView(t, countsByName, myTierName))
  });
});

// POST /join  {event, tierName}  — record or replace the signed-in user's join
// (one membership per person, per event). Requires EventMembership: only
// attendees of the event may join its society. This is a pledge — no charge is
// made. Joining a different tier replaces the previous one rather than stacking.
router.post('/join', async (req, res) => {
  const me = req.user._id;
  const { event, tierName } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!tierName || !String(tierName).trim()) {
    return res.status(400).json({ message: 'Tier required' });
  }

  // Authorization: only attendees of the event may join its society.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to become a member' });
  }

  // Seed tiers if needed, then validate the requested tier exists for this event.
  const tiers = await ensureMembershipTiers(event);
  const target = tiers.find((t) => t.name === String(tierName).trim());
  if (!target) {
    return res.status(404).json({ message: 'Tier not found' });
  }

  // One membership per (user, event): upsert replaces any previous tier rather
  // than stacking, enforced atomically against the unique (user, event) index.
  await MembershipJoin.findOneAndUpdate(
    { user: me, event },
    { $set: { tierName: target.name } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const countsByName = await membershipCountsByName(event);

  res.json({
    joinedTierName: target.name,
    totalMembers: Object.values(countsByName).reduce((a, b) => a + b, 0),
    tiers: tiers.map((t) => membershipTierView(t, countsByName, target.name))
  });
});

export default router;
