// ===== CONVENE BACKEND: routes/groups.js =====
// Topic-based group spaces inside an event: browse rooms (each annotated with a
// member count and whether the signed-in user has joined), create a room, join a
// room, and read/post the room's chat. Membership is a toggleable set, so joining
// is idempotent. When you post into a group, every other member is notified so
// conversations stay alive even when people aren't watching the screen.
import express from 'express';
import mongoose from 'mongoose';
import GroupSpace from '../models/GroupSpace.js';
import GroupMessage from '../models/GroupMessage.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a group for the client, annotated for the signed-in user.
const groupView = (g, me) => ({
  id: String(g._id),
  name: g.name,
  topic: g.topic || '',
  memberCount: (g.members || []).length,
  joined: (g.members || []).some((u) => String(u) === me),
  createdAt: g.createdAt
});

// Shape a chat message with its author's display name.
const messageView = (m, me) => ({
  id: String(m._id),
  body: m.body,
  authorName: m.author && m.author.name ? m.author.name : 'Attendee',
  mine: m.author && String(m.author._id || m.author) === me,
  createdAt: m.createdAt
});

// GET /?event=  — all group spaces for an event, newest first, each with its
// member count and whether I've joined.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const groups = await GroupSpace.find({ event }).sort({ createdAt: -1 });
  res.json(groups.map((g) => groupView(g, me)));
});

// POST /  {event, name, topic}  — create a new group space. The creator is the
// first member, so they can chat immediately without a separate join.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, name, topic } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!name || !name.trim()) return res.status(400).json({ message: 'Group name required' });

  const group = await GroupSpace.create({
    event,
    name: name.trim(),
    topic: (topic || '').trim(),
    members: [req.user._id]
  });
  res.json(groupView(group, me));
});

// POST /:id/join  — join a group (idempotent: joining twice is a no-op).
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid group' });
  }
  const group = await GroupSpace.findById(req.params.id);
  if (!group) return res.status(404).json({ message: 'Group not found' });

  if (!group.members.some((u) => String(u) === me)) {
    group.members.push(req.user._id);
    await group.save();
  }
  res.json(groupView(group, me));
});

// GET /:id/messages  — the group's conversation, oldest first, each annotated
// with its author's name.
router.get('/:id/messages', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid group' });
  }
  const group = await GroupSpace.findById(req.params.id);
  if (!group) return res.status(404).json({ message: 'Group not found' });

  // Authorization: only members may read a group's messages (prevents IDOR).
  if (!group.members.some((u) => String(u) === me)) {
    return res.status(403).json({ message: 'Join this group to read its messages' });
  }

  const messages = await GroupMessage.find({ group: group._id })
    .sort({ createdAt: 1 })
    .populate('author', 'name');
  res.json(messages.map((m) => messageView(m, me)));
});

// POST /:id/messages  {body}  — post a message into the group. Joins the sender
// if they weren't already a member, then notifies every other member.
router.post('/:id/messages', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid group' });
  }
  const { body } = req.body || {};
  if (!body || !body.trim()) return res.status(400).json({ message: 'Message body required' });

  const group = await GroupSpace.findById(req.params.id);
  if (!group) return res.status(404).json({ message: 'Group not found' });

  // Posting implies membership — pull the sender in if they weren't already.
  if (!group.members.some((u) => String(u) === me)) {
    group.members.push(req.user._id);
    await group.save();
  }

  const message = await GroupMessage.create({
    group: group._id,
    author: req.user._id,
    body: body.trim()
  });

  // Notify the other members so the room stays lively.
  const recipients = group.members.filter((u) => String(u) !== me);
  await Promise.all(
    recipients.map((uid) =>
      createNotification(uid, {
        eventId: String(group.event),
        title: `${req.user.name || 'Someone'} posted in ${group.name}`,
        body: body.trim().slice(0, 140),
        category: 'community',
        sourceType: 'groupSpace',
        sourceId: String(group._id)
      })
    )
  );

  res.json(messageView({ ...message.toObject(), author: req.user }, me));
});

export default router;
