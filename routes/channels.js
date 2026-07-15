// ===== CONVENE BACKEND: routes/channels.js =====
// Community Channels — year-round, persistent topic channels that span the whole
// community rather than a single event. Browse channels (each annotated with a
// follower count and whether the signed-in user is following), toggle following,
// and read/post a channel's feed. Following is a toggleable set, so it's
// idempotent per direction. Posting auto-follows the author so their channels
// stay in their feed, and only followers may post.
import express from 'express';
import mongoose from 'mongoose';
import Channel from '../models/Channel.js';
import ChannelPost from '../models/ChannelPost.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a channel for the client, annotated for the signed-in user.
const channelView = (c, me) => ({
  id: String(c._id),
  name: c.name,
  slug: c.slug,
  description: c.description || '',
  topic: c.topic || '',
  followerCount: (c.followers || []).length,
  following: (c.followers || []).some((u) => String(u) === me),
  createdAt: c.createdAt
});

// Shape a post with its author's display name.
const postView = (p, me) => ({
  id: String(p._id),
  body: p.body,
  authorName: p.author && p.author.name ? p.author.name : 'Member',
  mine: p.author && String(p.author._id || p.author) === me,
  ts: p.ts || p.createdAt
});

// GET /  — all channels, newest first, each with its follower count and whether
// I'm following.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const channels = await Channel.find().sort({ createdAt: -1 });
  res.json(channels.map((c) => channelView(c, me)));
});

// POST /:id/follow  — toggle following a channel (idempotent per direction).
router.post('/:id/follow', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid channel' });
  }
  const channel = await Channel.findById(req.params.id);
  if (!channel) return res.status(404).json({ message: 'Channel not found' });

  const already = channel.followers.some((u) => String(u) === me);
  if (already) {
    channel.followers = channel.followers.filter((u) => String(u) !== me);
  } else {
    channel.followers.push(req.user._id);
  }
  await channel.save();
  res.json(channelView(channel, me));
});

// GET /:id/posts  — the channel's feed, oldest first, each annotated with its
// author's name.
router.get('/:id/posts', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid channel' });
  }
  const channel = await Channel.findById(req.params.id);
  if (!channel) return res.status(404).json({ message: 'Channel not found' });

  const posts = await ChannelPost.find({ channel: channel._id })
    .sort({ ts: 1 })
    .populate('author', 'name');
  res.json(posts.map((p) => postView(p, me)));
});

// POST /:id/posts  {body}  — post into a channel. Followers may post; posting
// auto-follows the author if they weren't already following.
router.post('/:id/posts', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid channel' });
  }
  const { body } = req.body || {};
  if (!body || !body.trim()) return res.status(400).json({ message: 'Post body required' });

  const channel = await Channel.findById(req.params.id);
  if (!channel) return res.status(404).json({ message: 'Channel not found' });

  // Posting implies following — pull the author in if they weren't already.
  if (!channel.followers.some((u) => String(u) === me)) {
    channel.followers.push(req.user._id);
    await channel.save();
  }

  const post = await ChannelPost.create({
    channel: channel._id,
    author: req.user._id,
    body: body.trim(),
    ts: new Date()
  });

  res.json(postView({ ...post.toObject(), author: req.user }, me));
});

export default router;
