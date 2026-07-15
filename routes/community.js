// ===== CONVENE BACKEND: routes/community.js =====
// The event-wide community feed: top-level posts, threaded replies, and a
// toggleable like on every post. A reply is just a post with a `parent`, so the
// same shaping and like logic apply at both levels. Reply counts are gathered in
// one aggregate pass rather than N queries, and likes are computed from the
// liker set so a user counts exactly once. When someone replies to your post we
// notify you (suppressed if you replied to yourself).
import express from 'express';
import mongoose from 'mongoose';
import CommunityPost from '../models/CommunityPost.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a post for the client, annotated for the signed-in user. `replyCount`
// is optional because reply rows don't carry one.
const postView = (p, me, replyCount) => ({
  id: String(p._id),
  body: p.body,
  authorName: p.author && p.author.name ? p.author.name : 'Attendee',
  mine: p.author && String(p.author._id || p.author) === me,
  likeCount: (p.likes || []).length,
  likedByMe: (p.likes || []).some((u) => String(u) === me),
  replyCount: replyCount ?? 0,
  parent: p.parent ? String(p.parent) : null,
  createdAt: p.createdAt
});

// GET /?event=  — top-level posts for an event, newest first, each annotated
// with its author name, like count, and number of replies.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const posts = await CommunityPost.find({ event, parent: null })
    .sort({ createdAt: -1 })
    .populate('author', 'name');

  // One aggregate pass to count replies per top-level post.
  const ids = posts.map((p) => p._id);
  const counts = ids.length
    ? await CommunityPost.aggregate([
        { $match: { parent: { $in: ids } } },
        { $group: { _id: '$parent', n: { $sum: 1 } } }
      ])
    : [];
  const countBy = new Map(counts.map((c) => [String(c._id), c.n]));

  res.json(posts.map((p) => postView(p, me, countBy.get(String(p._id)) || 0)));
});

// POST /  {event, body, parent?}  — create a post or (with parent) a reply.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, body, parent } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!body || !body.trim()) return res.status(400).json({ message: 'Post body required' });

  let parentPost = null;
  if (parent) {
    if (!mongoose.isValidObjectId(parent)) {
      return res.status(400).json({ message: 'Invalid parent' });
    }
    parentPost = await CommunityPost.findById(parent);
    if (!parentPost) return res.status(404).json({ message: 'Parent post not found' });
  }

  const post = await CommunityPost.create({
    event,
    author: me,
    body: body.trim(),
    parent: parentPost ? parentPost._id : null
  });

  // Tell the parent's author someone replied (notify.js suppresses self-replies
  // only if muted; guard self here so we never ping ourselves).
  if (parentPost && String(parentPost.author) !== me) {
    await createNotification(parentPost.author, {
      eventId: event,
      title: `${req.user.name || 'Someone'} replied to your post`,
      body: body.trim().slice(0, 140),
      category: 'community',
      sourceType: 'communityPost',
      sourceId: String(parentPost._id)
    });
  }

  res.json(postView({ ...post.toObject(), author: req.user }, me, 0));
});

// POST /:id/like  — toggle my like on a post (works for posts and replies).
router.post('/:id/like', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid post' });
  }
  const post = await CommunityPost.findById(req.params.id).populate('author', 'name');
  if (!post) return res.status(404).json({ message: 'Post not found' });

  const had = post.likes.some((u) => String(u) === me);
  post.likes = had ? post.likes.filter((u) => String(u) !== me) : [...post.likes, req.user._id];
  await post.save();

  // Reply count is only meaningful for top-level posts; reuse the same view.
  const replyCount = post.parent ? 0 : await CommunityPost.countDocuments({ parent: post._id });
  res.json(postView(post, me, replyCount));
});

// GET /:id/replies  — a post's replies, oldest first (conversation order).
router.get('/:id/replies', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid post' });
  }
  const replies = await CommunityPost.find({ parent: req.params.id })
    .sort({ createdAt: 1 })
    .populate('author', 'name');
  res.json(replies.map((r) => postView(r, me, 0)));
});

export default router;
