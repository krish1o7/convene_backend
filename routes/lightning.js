// ===== CONVENE BACKEND: routes/lightning.js =====
// Lightning Talks — attendees propose to GIVE a 5-minute lightning talk at an
// event (title + abstract); other attendees upvote the proposals they'd most
// like to see. Each proposal comes back annotated for the signed-in user (its
// upvote count, whether they've voted, and whether it's theirs), plus whether an
// organizer has slotted it into the program. Reading and proposing both require
// EventMembership of the talk's event, since the board is member-generated
// content. Proposers may withdraw their own proposal.
import express from 'express';
import mongoose from 'mongoose';
import LightningTalk from '../models/LightningTalk.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a lightning talk proposal for the client, annotated for the signed-in user.
const lightningView = (t, me) => {
  const mine = String(t.proposer && (t.proposer._id || t.proposer)) === me;
  return {
    id: String(t._id),
    title: t.title,
    abstract: t.abstract,
    proposerName: t.proposer && t.proposer.name ? t.proposer.name : 'Attendee',
    upvoteCount: (t.upvotes || []).length,
    voted: (t.upvotes || []).some((u) => String(u) === me),
    isMine: mine,
    slotAssigned: !!t.slotAssigned,
    order: t.order || 0,
    createdAt: t.createdAt
  };
};

// GET /?event=  — an event's proposals, most-upvoted first (ties broken by the
// running order, then newest). Reading requires EventMembership since proposals
// are member-generated content.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its proposals.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see lightning talks' });
  }

  const talks = await LightningTalk.find({ event })
    .sort({ createdAt: -1 })
    .populate('proposer', 'name');

  const shaped = talks
    .map((t) => lightningView(t, me))
    .sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      a.order - b.order ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {title, abstract, event}  — propose a lightning talk. The proposer
// auto-upvotes their own proposal so the card reflects their support. Requires
// EventMembership of the event.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, title, abstract } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Title required' });
  if (!abstract || !abstract.trim()) return res.status(400).json({ message: 'Abstract required' });

  // Authorization: only attendees of the event may propose a talk.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to propose a lightning talk' });
  }

  const talk = await LightningTalk.create({
    event,
    proposer: req.user._id,
    title: title.trim(),
    abstract: abstract.trim(),
    upvotes: [req.user._id],
    slotAssigned: false,
    order: 0
  });

  res.json(lightningView({ ...talk.toObject(), proposer: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction). Requires
// EventMembership of the talk's event.
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lightning talk' });
  }
  const talk = await LightningTalk.findById(req.params.id);
  if (!talk) return res.status(404).json({ message: 'Lightning talk not found' });

  // Authorization: only attendees of the talk's event may upvote it.
  const member = await EventMembership.findOne({ user: req.user._id, event: talk.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on lightning talks' });
  }

  const already = talk.upvotes.some((u) => String(u) === me);
  if (already) {
    talk.upvotes = talk.upvotes.filter((u) => String(u) !== me);
  } else {
    talk.upvotes.push(req.user._id);
  }
  await talk.save();
  await talk.populate('proposer', 'name');
  res.json(lightningView(talk, me));
});

// DELETE /:id  — withdraw a proposal. Proposer only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid lightning talk' });
  }
  const talk = await LightningTalk.findById(req.params.id);
  if (!talk) return res.status(404).json({ message: 'Lightning talk not found' });

  // Authorization: only the proposer may withdraw their proposal.
  if (String(talk.proposer) !== me) {
    return res.status(403).json({ message: 'Not your lightning talk' });
  }

  await talk.deleteOne();
  res.json({ ok: true, id: String(talk._id) });
});

export default router;
