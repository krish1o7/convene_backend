// ===== CONVENE BACKEND: routes/coffeechats.js =====
// Coffee Chats — schedule informal 1:1 coffee chats by interest, lighter than a
// formal meeting. Attendees host a slot (a topic, a place, a time) and other
// attendees claim the single open spot. The list returns the upcoming open slots
// for an event plus the slots you host or have claimed, each annotated for the
// signed-in user with the host's name, whether it's claimed, and who claimed it.
// Hosting and claiming both require event membership; claiming is performed
// atomically (only if the slot is still unclaimed and isn't your own) so two
// people can never grab the same chat. The host can cancel (deletes the slot);
// a claimer can cancel to release the spot back to open.
import express from 'express';
import mongoose from 'mongoose';
import CoffeeChatSlot from '../models/CoffeeChatSlot.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a coffee chat slot for the client, annotated for the signed-in user.
const coffeeChatView = (s, me) => {
  const host = s.host;
  const claimer = s.claimedBy;
  return {
    id: String(s._id),
    topic: s.topic,
    location: s.location || '',
    startTime: s.startTime,
    hostId: String(host && (host._id || host)),
    hostName: host && host.name ? host.name : 'Attendee',
    claimed: !!claimer,
    claimerId: claimer ? String(claimer._id || claimer) : null,
    claimerName: claimer ? (claimer.name ? claimer.name : 'Attendee') : null,
    isHost: String(host && (host._id || host)) === me,
    isClaimer: claimer ? String(claimer._id || claimer) === me : false,
    createdAt: s.createdAt
  };
};

// GET /?event=  — the upcoming open slots for an event plus the slots the
// signed-in user hosts or has claimed, soonest first. Reads of this member-
// generated content require event membership. Demo fallback: if nothing is
// upcoming, surface the earliest slots so the board is never empty.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may browse its coffee chats.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see coffee chats' });
  }

  const slots = await CoffeeChatSlot.find({ event })
    .sort({ startTime: 1 })
    .populate('host', 'name')
    .populate('claimedBy', 'name');

  const now = new Date();
  // Slots relevant to the user: upcoming open ones, plus anything they host or
  // have claimed (regardless of whether it's still upcoming).
  const relevant = slots.filter((s) => {
    const upcomingOpen = !s.claimedBy && new Date(s.startTime) > now;
    const mine =
      String(s.host._id || s.host) === me ||
      (s.claimedBy && String(s.claimedBy._id || s.claimedBy) === me);
    return upcomingOpen || mine;
  });

  // Demo fallback: nothing upcoming and nothing of the user's own — surface the
  // earliest few slots so the board isn't empty (mirrors routes/live.js).
  const source = relevant.length ? relevant : slots.slice(0, 5);
  res.json(source.map((s) => coffeeChatView(s, me)));
});

// POST /  {topic, location, startTime, event}  — host a coffee chat slot. Requires
// event membership.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { topic, location, startTime, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!topic || !topic.trim()) return res.status(400).json({ message: 'Topic required' });
  const when = new Date(startTime);
  if (!startTime || isNaN(when.getTime())) {
    return res.status(400).json({ message: 'Valid start time required' });
  }

  // Authorization: only attendees of the event may host a coffee chat.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to host a coffee chat' });
  }

  const slot = await CoffeeChatSlot.create({
    event,
    host: req.user._id,
    topic: topic.trim(),
    location: (location || '').trim(),
    startTime: when,
    claimedBy: null
  });

  res.json(coffeeChatView({ ...slot.toObject(), host: req.user }, me));
});

// POST /:id/claim  — claim an open slot. Requires event membership. Claims
// atomically: only succeeds if the slot is still unclaimed and isn't your own,
// evaluated server-side in one operation. This closes the TOCTOU race where two
// concurrent claims could both pass a separate "is it open?" check.
router.post('/:id/claim', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid coffee chat' });
  }
  const slot = await CoffeeChatSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Coffee chat not found' });

  // Authorization: only attendees of the slot's event may claim it.
  const member = await EventMembership.findOne({ user: req.user._id, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to claim a coffee chat' });
  }

  // You can't claim your own slot.
  if (String(slot.host) === me) {
    return res.status(400).json({ message: "You can't claim your own coffee chat" });
  }

  // Claim atomically: only set claimedBy if it's still null AND the host isn't
  // the claimer, in a single operation.
  const claimed = await CoffeeChatSlot.findOneAndUpdate(
    { _id: slot._id, claimedBy: null, host: { $ne: req.user._id } },
    { $set: { claimedBy: req.user._id } },
    { new: true }
  )
    .populate('host', 'name')
    .populate('claimedBy', 'name');
  if (!claimed) {
    return res.status(409).json({ message: 'This coffee chat is already claimed' });
  }
  res.json(coffeeChatView(claimed, me));
});

// POST /:id/cancel  — the host deletes the slot, or the claimer releases their
// claim (the slot returns to open). No-op for anyone else.
router.post('/:id/cancel', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid coffee chat' });
  }
  const slot = await CoffeeChatSlot.findById(req.params.id);
  if (!slot) return res.status(404).json({ message: 'Coffee chat not found' });

  const isHost = String(slot.host) === me;
  const isClaimer = slot.claimedBy && String(slot.claimedBy) === me;

  if (isHost) {
    // The host cancels — remove the slot entirely.
    await slot.deleteOne();
    return res.json({ ok: true, id: String(slot._id), deleted: true });
  }

  if (isClaimer) {
    // The claimer releases their spot — the slot returns to open. Done atomically
    // so a concurrent host-cancel can't resurrect a deleted slot.
    const released = await CoffeeChatSlot.findOneAndUpdate(
      { _id: slot._id, claimedBy: req.user._id },
      { $set: { claimedBy: null } },
      { new: true }
    )
      .populate('host', 'name')
      .populate('claimedBy', 'name');
    if (!released) return res.status(404).json({ message: 'Coffee chat not found' });
    return res.json(coffeeChatView(released, me));
  }

  return res.status(403).json({ message: 'Only the host or claimer can cancel this chat' });
});

export default router;
