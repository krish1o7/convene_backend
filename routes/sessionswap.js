// ===== CONVENE BACKEND: routes/sessionswap.js =====
// Session Swap — a peer board for trading limited-capacity session seats inside
// an event. Attendees post an offer (a seat they'll give up) or a request (a
// seat they want) for a named session; each open post comes back annotated for
// the signed-in user with `isMine` and the author's display name. Another
// attendee can match a post (which is NOT their own) — the post flips to
// `matched`, records who matched it, and drops off the open board. Authors may
// delete their own posts. Posting, matching, and reading the board all require
// EventMembership, since this is member-generated content tied to a shared,
// limited resource (seats). Matching is an atomic guarded update so two people
// can't both match the same open post.
import express from 'express';
import mongoose from 'mongoose';
import SessionSwap from '../models/SessionSwap.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['offer', 'request'];

// Shape a swap post for the client, annotated for the signed-in user.
const swapView = (s, me) => ({
  id: String(s._id),
  kind: s.kind,
  sessionTitle: s.sessionTitle,
  note: s.note || '',
  status: s.status,
  isMine: String(s.user && (s.user._id || s.user)) === me,
  authorName: s.user && s.user.name ? s.user.name : 'Attendee',
  createdAt: s.createdAt
});

// GET /?event=  — an event's open swap posts, newest first, each annotated with
// `isMine` and the author's name. Reading member-generated content requires
// membership in the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its swap board.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view the swap board' });
  }

  const posts = await SessionSwap.find({ event, status: 'open' })
    .sort({ createdAt: -1 })
    .populate('user', 'name');
  res.json(posts.map((s) => swapView(s, me)));
});

// POST /  {kind, sessionTitle, note, event}  — post an offer or request. Only
// attendees of the event may post.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { kind, sessionTitle, note, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!KINDS.includes(kind)) {
    return res.status(400).json({ message: 'Valid kind required' });
  }
  if (!sessionTitle || !sessionTitle.trim()) {
    return res.status(400).json({ message: 'Session title required' });
  }

  // Authorization: only attendees of the event may post to its swap board.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to post a swap' });
  }

  const post = await SessionSwap.create({
    event,
    user: req.user._id,
    kind,
    sessionTitle: sessionTitle.trim(),
    note: (note || '').trim(),
    status: 'open',
    matchedWith: null
  });

  res.json(swapView({ ...post.toObject(), user: req.user }, me));
});

// POST /:id/match  — agree to a post. Flips status to `matched` and records the
// signed-in user as `matchedWith`. You cannot match your own post, and only an
// open post can be matched. The status guard is enforced atomically so two
// concurrent matches can't both claim the same open post.
router.post('/:id/match', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid swap' });
  }
  const post = await SessionSwap.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Swap not found' });

  // Authorization: only attendees of the post's event may match it.
  const member = await EventMembership.findOne({ user: req.user._id, event: post.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to match a swap' });
  }

  // You can't match your own post.
  if (String(post.user) === me) {
    return res.status(400).json({ message: 'You cannot match your own post' });
  }

  // Match atomically: only flip the post if it is still open AND not the
  // matcher's own, evaluated server-side in one operation. This closes the
  // TOCTOU race where two attendees could both match the same open post.
  const matched = await SessionSwap.findOneAndUpdate(
    { _id: post._id, status: 'open', user: { $ne: req.user._id } },
    { $set: { status: 'matched', matchedWith: req.user._id } },
    { new: true }
  ).populate('user', 'name');
  if (!matched) {
    return res.status(409).json({ message: 'This post is no longer available' });
  }
  res.json(swapView(matched, me));
});

// DELETE /:id  — remove a swap post. Author only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid swap' });
  }
  const post = await SessionSwap.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Swap not found' });

  // Authorization: only the author may delete their post.
  if (String(post.user) !== me) {
    return res.status(403).json({ message: 'Not your post' });
  }

  await post.deleteOne();
  res.json({ ok: true, id: String(post._id) });
});

export default router;
