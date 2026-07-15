// ===== CONVENE BACKEND: routes/posterprint.js =====
// Poster Print — order on-site poster printing for an event and track its pickup
// status. Orders are owner-scoped: an attendee lists and creates their own orders
// (creating one requires being a member of the event, so you can't queue prints in
// events you haven't joined). Each order moves through a pickup lifecycle
// (submitted → printing → ready → collected) that only organizers running the
// print shop may advance, gated via EventMembership role 'organizer'.
import express from 'express';
import mongoose from 'mongoose';
import PosterPrintOrder from '../models/PosterPrintOrder.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const SIZES = ['A0', 'A1', 'A2'];
const FINISHES = ['matte', 'glossy'];
const STATUSES = ['submitted', 'printing', 'ready', 'collected'];

// Shape an order for the client, keyed by `id`.
const orderView = (o) => ({
  id: String(o._id),
  title: o.title,
  size: o.size,
  finish: o.finish,
  status: o.status,
  note: o.note || '',
  createdAt: o.createdAt,
  updatedAt: o.updatedAt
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

// GET /?event=  — the signed-in user's poster orders for an event, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const orders = await PosterPrintOrder.find({ user: me, event }).sort({ createdAt: -1 });
  res.json(orders.map(orderView));
});

// POST /  {event, title, size, finish, note}  — place a poster print order. Only
// attendees of the event may submit one (prevents queuing prints across events you
// have not joined).
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, title, size, finish, note } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Poster title required' });

  // Authorization: only attendees of the event may place an order.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to order poster printing' });
  }

  const safeSize = SIZES.includes(size) ? size : 'A0';
  const safeFinish = FINISHES.includes(finish) ? finish : 'matte';

  const order = await PosterPrintOrder.create({
    user: me,
    event,
    title: title.trim(),
    size: safeSize,
    finish: safeFinish,
    note: typeof note === 'string' ? note.trim() : '',
    status: 'submitted'
  });
  res.json(orderView(order));
});

// PATCH /:id  {status}  — advance an order's pickup status. Organizer only (gated
// via EventMembership role 'organizer' for the order's event).
router.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid order' });
  }
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Valid status required' });
  }

  const order = await PosterPrintOrder.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Order not found' });

  // Authorization: only organizers of this event may change pickup status.
  if (!(await isOrganizer(req.user._id, order.event))) {
    return res.status(403).json({ message: 'Only organizers can update status' });
  }

  order.status = status;
  await order.save();
  res.json(orderView(order));
});

export default router;
