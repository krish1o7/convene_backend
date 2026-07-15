// ===== CONVENE BACKEND: routes/messages.js =====
// One-to-one messaging. A "thread" is the implicit conversation between me and
// one other person; we derive threads by scanning my messages and collapsing
// them by the other participant, surfacing the most recent message per person.
import express from 'express';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const personOf = (u) =>
  u
    ? {
        id: String(u._id),
        name: u.name,
        headline: u.headline || '',
        affiliation: u.affiliation || ''
      }
    : null;

const messageOf = (m) => ({
  id: String(m._id),
  sender: String(m.sender),
  recipient: String(m.recipient),
  body: m.body,
  sentAt: m.sentAt,
  readAt: m.readAt,
  mine: undefined // filled per-request below
});

// GET /threads — one row per conversation, with the other person and the most
// recent message. Sorted newest-first so active conversations rise to the top.
router.get('/threads', async (req, res) => {
  const me = String(req.user._id);
  const all = await Message.find({ $or: [{ sender: me }, { recipient: me }] }).sort({ sentAt: -1 });

  const byOther = new Map(); // otherUserId -> { lastMessage, unread }
  for (const m of all) {
    const other = String(m.sender) === me ? String(m.recipient) : String(m.sender);
    if (!byOther.has(other)) byOther.set(other, { last: m, unread: 0 });
    const entry = byOther.get(other);
    // Count messages they sent me that I haven't read yet.
    if (String(m.recipient) === me && !m.readAt) entry.unread += 1;
  }

  const otherIds = [...byOther.keys()];
  const users = await User.find({ _id: { $in: otherIds } });
  const userById = new Map(users.map((u) => [String(u._id), u]));

  const threads = otherIds.map((otherId) => {
    const { last, unread } = byOther.get(otherId);
    return {
      otherUser: personOf(userById.get(otherId)) || { id: otherId, name: 'Unknown', headline: '', affiliation: '' },
      lastMessage: {
        ...messageOf(last),
        mine: String(last.sender) === me
      },
      unread
    };
  });

  // Newest conversation first (lastMessage already the most recent per thread).
  threads.sort((a, b) => new Date(b.lastMessage.sentAt) - new Date(a.lastMessage.sentAt));
  res.json(threads);
});

// GET /with/:userId — full conversation with one person, oldest-first for a
// natural chat scroll. Side effect: mark their messages to me as read.
router.get('/with/:userId', async (req, res) => {
  const me = String(req.user._id);
  const them = req.params.userId;

  const msgs = await Message.find({
    $or: [
      { sender: me, recipient: them },
      { sender: them, recipient: me }
    ]
  }).sort({ sentAt: 1 });

  // Mark unread inbound messages as read now that they're being viewed.
  await Message.updateMany(
    { sender: them, recipient: me, readAt: null },
    { $set: { readAt: new Date() } }
  );

  const other = await User.findById(them);
  res.json({
    otherUser: personOf(other) || { id: them, name: 'Unknown', headline: '', affiliation: '' },
    messages: msgs.map((m) => ({ ...messageOf(m), mine: String(m.sender) === me }))
  });
});

// POST / — send a message. Notifies the recipient.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { recipientId, body, event = null } = req.body || {};
  if (!recipientId || recipientId === me) return res.status(400).json({ message: 'Invalid recipient' });
  const text = (body || '').trim();
  if (!text) return res.status(400).json({ message: 'Message body required' });

  const msg = await Message.create({
    sender: me,
    recipient: recipientId,
    event,
    body: text,
    sentAt: new Date()
  });

  await createNotification(recipientId, {
    eventId: event,
    title: `${req.user.name} sent you a message`,
    body: text.slice(0, 120),
    category: 'system',
    sourceType: 'message',
    sourceId: String(msg._id)
  });

  res.json({ ...messageOf(msg), mine: true });
});

export default router;
