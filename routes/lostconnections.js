// ===== CONVENE BACKEND: routes/lostconnections.js =====
// Lost Connections — an "I met someone but lost their info" board inside an event.
// An attendee posts a description of someone they met (where, and what they
// remember); other attendees who recognize themselves claim "that's me" to
// reconnect. The list returns open posts newest first, each annotated for the
// signed-in user with whether it's theirs and the poster's display name. Posting,
// reading, and claiming all require EventMembership (this is member-generated
// content). Claiming flips the post to `reconnected` atomically so two people
// can't both claim an open post, and you can't claim your own. Only the poster
// can delete their post.
import express from 'express';
import mongoose from 'mongoose';
import LostConnection from '../models/LostConnection.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a lost-connection post for the client, annotated for the signed-in user.
const lostConnectionView = (c, me) => ({
  id: String(c._id),
  whereMet: c.whereMet,
  description: c.description,
  status: c.status,
  isMine: String(c.poster && (c.poster._id || c.poster)) === me,
  posterName: c.poster && c.poster.name ? c.poster.name : 'Attendee',
  createdAt: c.createdAt
});

// GET /?event=  — an event's open posts, newest first. Requires EventMembership
// to read (this is member-generated content).
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its lost-connection board.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see lost connections' });
  }

  const posts = await LostConnection.find({ event, status: 'open' })
    .sort({ createdAt: -1 })
    .populate('poster', 'name');
  res.json(posts.map((c) => lostConnectionView(c, me)));
});

// POST /  {event, whereMet, description}  — post a description of someone you met.
// Requires EventMembership.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, whereMet, description } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!whereMet || !whereMet.trim()) {
    return res.status(400).json({ message: 'Where you met is required' });
  }
  if (!description || !description.trim()) {
    return res.status(400).json({ message: 'Description is required' });
  }

  // Authorization: only attendees of the event may post.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to post a lost connection' });
  }

  const post = await LostConnection.create({
    event,
    poster: req.user._id,
    whereMet: whereMet.trim(),
    description: description.trim(),
    status: 'open',
    claimedBy: null
  });

  res.json(lostConnectionView({ ...post.toObject(), poster: req.user }, me));
});

// POST /:id/claim  — claim "that's me" to reconnect. Flips the post to
// `reconnected` and records the claimer. You can't claim your own post, and the
// flip is atomic so an already-claimed post can't be claimed twice.
router.post('/:id/claim', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid post' });
  }
  const post = await LostConnection.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Post not found' });

  // Authorization: only attendees of the post's event may claim it.
  const member = await EventMembership.findOne({ user: req.user._id, event: post.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to reconnect' });
  }

  // You can't claim your own post.
  if (String(post.poster) === me) {
    return res.status(400).json({ message: "You can't claim your own post" });
  }

  // Claim atomically: only flip the post if it's still open, evaluated
  // server-side in one operation. This closes the race where two attendees could
  // both pass a separate status check and both claim the same open post.
  const claimed = await LostConnection.findOneAndUpdate(
    { _id: post._id, status: 'open' },
    { $set: { status: 'reconnected', claimedBy: req.user._id } },
    { new: true }
  ).populate('poster', 'name');
  if (!claimed) {
    return res.status(409).json({ message: 'This post was already claimed' });
  }
  res.json(lostConnectionView(claimed, me));
});

// DELETE /:id  — remove a post. Poster only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid post' });
  }
  const post = await LostConnection.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Post not found' });

  // Authorization: only the poster may delete their own post.
  if (String(post.poster) !== me) {
    return res.status(403).json({ message: 'Not your post' });
  }

  await post.deleteOne();
  res.json({ ok: true, id: String(post._id) });
});

export default router;
