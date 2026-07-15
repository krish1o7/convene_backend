// ===== CONVENE BACKEND: routes/merch.js =====
// Merch Store — attendees browse an event's conference merchandise and reserve a
// unit to pick up (and pay for) at the merch booth; there is no real payment in
// the app, only a stock-holding reservation. Each item is annotated for the
// signed-in user with whether they've reserved it, the size they chose, and how
// many units remain. Reserving holds exactly one unit (a user may hold at most
// one per item) and is enforced atomically so a low-stock item can't be
// over-reserved; cancelling releases the user's held unit.
import express from 'express';
import mongoose from 'mongoose';
import MerchItem from '../models/MerchItem.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a merch item for the client, annotated for the signed-in user.
const itemView = (m, me) => {
  const reservedCount = (m.reservedBy || []).length;
  const mine = (m.reservedBy || []).find((r) => String(r.user) === me);
  return {
    id: String(m._id),
    name: m.name,
    description: m.description || '',
    priceLabel: m.priceLabel || '',
    sizes: m.sizes || [],
    stock: m.stock,
    remaining: Math.max(0, m.stock - reservedCount),
    reservedCount,
    reserved: !!mine,
    reservedSize: mine ? (mine.size || '') : '',
    createdAt: m.createdAt
  };
};

// GET /?event=  — an event's merch items, newest first, each with a `reserved`
// flag, the user's chosen size, and remaining stock. Reading this member-facing
// store requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its merch store.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its merch store' });
  }

  const items = await MerchItem.find({ event }).sort({ createdAt: -1 });
  res.json(items.map((m) => itemView(m, me)));
});

// POST /:id/reserve  {size}  — reserve one unit of an item. Requires membership
// of the item's event. A user may hold at most one reservation per item, and a
// reservation can only be placed while stock remains — both checks run inside a
// single atomic findOneAndUpdate so concurrent reserves can't over-subscribe.
router.post('/:id/reserve', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid item' });
  }
  const item = await MerchItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Item not found' });

  // Authorization: only attendees of the item's event may reserve it (prevents
  // reserving — and stock-squatting — across events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: item.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to reserve merch' });
  }

  // Validate the chosen size against the item's offered sizes. Size-less items
  // ignore the field; sized items require a valid pick.
  const sizes = item.sizes || [];
  let size = '';
  if (sizes.length > 0) {
    const requested = (req.body && req.body.size != null) ? String(req.body.size).trim() : '';
    if (!sizes.includes(requested)) {
      return res.status(400).json({ message: 'Please choose an available size' });
    }
    size = requested;
  }

  // Reserve atomically: only push the reservation if the user does not already
  // hold one AND total reservations are still below stock, evaluated server-side
  // in one operation. This closes the TOCTOU race where two concurrent reserves
  // could both pass a separate remaining-stock check.
  const reserved = await MerchItem.findOneAndUpdate(
    {
      _id: item._id,
      'reservedBy.user': { $ne: req.user._id },
      $expr: { $lt: [{ $size: '$reservedBy' }, '$stock'] }
    },
    { $push: { reservedBy: { user: req.user._id, size } } },
    { new: true }
  );
  if (!reserved) {
    // Disambiguate the two failure modes for a clearer client message.
    const already = item.reservedBy.some((r) => String(r.user) === me);
    if (already) return res.status(409).json({ message: 'You already reserved this item' });
    return res.status(409).json({ message: 'Sold out' });
  }
  res.json(itemView(reserved, me));
});

// POST /:id/cancel  — release the signed-in user's reservation on an item. Pulls
// only the caller's reservation; idempotent if they held none.
router.post('/:id/cancel', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid item' });
  }
  const item = await MerchItem.findById(req.params.id);
  if (!item) return res.status(404).json({ message: 'Item not found' });

  // Authorization: only attendees of the item's event may touch its reservations.
  const member = await EventMembership.findOne({ user: req.user._id, event: item.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to manage merch reservations' });
  }

  const updated = await MerchItem.findByIdAndUpdate(
    item._id,
    { $pull: { reservedBy: { user: req.user._id } } },
    { new: true }
  );
  res.json(itemView(updated, me));
});

export default router;
