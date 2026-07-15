// ===== CONVENE BACKEND: routes/broadcast.js =====
// Organizer push composer. A broadcast is not a stored document of its own —
// it fans out into one Notification per User (via the central notify service,
// which honors per-user category mutes). Because every recipient gets the same
// title/body/createdAt, we can reconstruct "what the organizer sent" by grouping
// broadcast notifications back together by (title, createdAt minute).
import express from 'express';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['agenda', 'networking', 'sponsor', 'logistics', 'system'];

// POST / — send a broadcast to every user. Creates one Notification each.
// Returns the number actually delivered (muted recipients are suppressed at the
// source, so `sent` can be lower than the total user count).
router.post('/', async (req, res) => {
  const { event, title, body = '', category } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!title || !title.trim()) return res.status(400).json({ message: 'title is required' });
  const cat = CATEGORIES.includes(category) ? category : 'logistics';

  const users = await User.find({}, '_id').lean();
  let sent = 0;
  for (const u of users) {
    const created = await createNotification(u._id, {
      eventId: event,
      title: title.trim(),
      body,
      category: cat,
      sourceType: 'broadcast',
      sourceId: String(req.user._id)
    });
    if (created) sent += 1;
  }

  res.status(201).json({ sent, recipients: users.length, title: title.trim(), category: cat });
});

// GET /sent?event= — recent broadcasts this organizer sent, de-duplicated back
// into one row per send. We collapse the per-user fanout by grouping on
// (title, createdAt) and report how many notifications each send produced.
router.get('/sent', async (req, res) => {
  const filter = { sourceType: 'broadcast', sourceId: String(req.user._id) };
  if (req.query.event) filter.event = req.query.event;

  const notifs = await Notification.find(filter).sort({ createdAt: -1 }).limit(500).lean();

  const groups = new Map();
  for (const n of notifs) {
    // Bucket by title + createdAt rounded to the second — one send writes all
    // recipients in the same instant, so this reliably regroups a single blast.
    const key = `${n.title}|${new Date(n.createdAt).toISOString().slice(0, 19)}`;
    if (!groups.has(key)) {
      groups.set(key, {
        _id: String(n._id),
        title: n.title,
        body: n.body,
        category: n.category,
        createdAt: n.createdAt,
        count: 0
      });
    }
    groups.get(key).count += 1;
  }

  const sent = Array.from(groups.values())
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 50);
  res.json(sent);
});

export default router;
