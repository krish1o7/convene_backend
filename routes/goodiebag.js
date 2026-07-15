// ===== CONVENE BACKEND: routes/goodiebag.js =====
// Goodie Bag — a digital bag of sponsor freebies, discount codes, trials, and
// downloads attendees can claim inside an event. Browse the bag (each item
// annotated for the signed-in user with how many claims are left and whether
// they've already claimed it) and claim an item. A claim is atomic and
// permanent: the route only adds you if you haven't claimed it yet AND there's
// supply left, evaluated server-side in one operation, so a near-empty item
// can't be over-claimed by concurrent requests. The redeemable `code` is only
// revealed in the response once you've claimed the item (or claim it now).
import express from 'express';
import mongoose from 'mongoose';
import GoodieItem from '../models/GoodieItem.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a goodie for the client, annotated for the signed-in user. The code is
// only included once the user has claimed the item (kept secret otherwise).
const goodieView = (g, me) => {
  const claimedCount = (g.claimedBy || []).length;
  const claimed = (g.claimedBy || []).some((u) => String(u) === me);
  const unlimited = !g.limit || g.limit <= 0;
  return {
    id: String(g._id),
    sponsor: g.sponsor,
    title: g.title,
    description: g.description || '',
    kind: g.kind,
    limit: g.limit || 0,
    unlimited,
    claimedCount,
    remaining: unlimited ? null : Math.max(0, g.limit - claimedCount),
    claimed,
    code: claimed ? g.code : null,
    createdAt: g.createdAt
  };
};

// GET /?event=  — an event's goodie bag, newest first, each item annotated with
// its remaining supply and whether I've claimed it (and, if so, its code).
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its goodie bag (the
  // bag and its claim counts are member-generated/limited content).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the goodie bag' });
  }

  const items = await GoodieItem.find({ event }).sort({ createdAt: -1 });
  res.json(items.map((g) => goodieView(g, me)));
});

// POST /:id/claim  — claim a goodie. Idempotent: claiming something you already
// hold returns it (with its code) without consuming more supply. Otherwise the
// claim is added atomically only if supply remains, closing the TOCTOU race
// where two concurrent claims could both pass a separate remaining-count check.
router.post('/:id/claim', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid goodie' });
  }
  const item = await GoodieItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Goodie not found' });

  // Authorization: only attendees of the goodie's event may claim it (prevents
  // claiming — and supply-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: item.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to claim goodies' });
  }

  // Already claimed: return the item (with its code) without touching supply.
  const already = item.claimedBy.some((u) => String(u) === me);
  if (already) {
    return res.json(goodieView(item, me));
  }

  const unlimited = !item.limit || item.limit <= 0;

  // Claim atomically: only add the user if they have not already claimed it AND
  // (for limited items) supply remains, evaluated server-side in one operation.
  const filter = {
    _id: item._id,
    claimedBy: { $ne: req.user._id }
  };
  if (!unlimited) {
    filter.$expr = { $lt: [{ $size: '$claimedBy' }, '$limit'] };
  }

  const claimed = await GoodieItem.findOneAndUpdate(
    filter,
    { $addToSet: { claimedBy: req.user._id } },
    { new: true }
  );
  if (!claimed) {
    return res.status(409).json({ message: 'This goodie is all claimed' });
  }
  res.json(goodieView(claimed, me));
});

export default router;
