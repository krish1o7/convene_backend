// ===== CONVENE BACKEND: routes/notifications.js =====
// The Notification Control Center API. Targets the #1 verified pain: too many
// alerts with no way to mute, clear, or trace them.
import express from 'express';
import Notification from '../models/Notification.js';
import NotificationPreference from '../models/NotificationPreference.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['agenda', 'networking', 'sponsor', 'logistics', 'system'];

// List the user's notifications, newest first (optionally scoped to an event).
router.get('/', async (req, res) => {
  const filter = { user: req.user._id };
  if (req.query.event) filter.event = req.query.event;
  const items = await Notification.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json(items);
});

// Unread count — drives the badge. A real count, so no phantom dots.
router.get('/unread-count', async (req, res) => {
  const count = await Notification.countDocuments({ user: req.user._id, isRead: false });
  res.json({ count });
});

// Mark one notification read.
router.post('/:id/read', async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { isRead: true });
  res.json({ ok: true });
});

// Mark everything read — the "clear all" that actually clears the badge.
router.post('/read-all', async (req, res) => {
  const filter = { user: req.user._id, isRead: false };
  if (req.query.event) filter.event = req.query.event;
  await Notification.updateMany(filter, { isRead: true });
  res.json({ ok: true });
});

// Delete all notifications (hard clear), optionally scoped to an event.
router.delete('/', async (req, res) => {
  const filter = { user: req.user._id };
  if (req.query.event) filter.event = req.query.event;
  await Notification.deleteMany(filter);
  res.json({ ok: true });
});

// Preferences: return one row per category (defaults filled for missing ones).
router.get('/preferences', async (req, res) => {
  const event = req.query.event || null;
  const existing = await NotificationPreference.find({ user: req.user._id, event });
  const byCategory = new Map(existing.map((p) => [p.category, p]));
  const result = CATEGORIES.map((category) => {
    const p = byCategory.get(category);
    return {
      category,
      muted: p ? p.muted : false,
      quietHoursStart: p ? p.quietHoursStart : '',
      quietHoursEnd: p ? p.quietHoursEnd : ''
    };
  });
  res.json(result);
});

// Upsert a single category preference (mute toggle, quiet hours).
router.put('/preferences', async (req, res) => {
  const { event = null, category, muted, quietHoursStart, quietHoursEnd } = req.body || {};
  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ message: 'Invalid category' });
  }
  const update = {};
  if (typeof muted === 'boolean') update.muted = muted;
  if (typeof quietHoursStart === 'string') update.quietHoursStart = quietHoursStart;
  if (typeof quietHoursEnd === 'string') update.quietHoursEnd = quietHoursEnd;
  const pref = await NotificationPreference.findOneAndUpdate(
    { user: req.user._id, event, category },
    { $set: update },
    { new: true, upsert: true }
  );
  res.json({
    category: pref.category,
    muted: pref.muted,
    quietHoursStart: pref.quietHoursStart,
    quietHoursEnd: pref.quietHoursEnd
  });
});

// Create a test notification for the current user (respects mute). Handy for
// development and for the E2E mute/clear-all checks.
router.post('/test', async (req, res) => {
  const { event = null, category = 'system', title = 'Test notification', body = '' } = req.body || {};
  const created = await createNotification(req.user._id, {
    eventId: event,
    title,
    body,
    category,
    sourceType: 'test',
    sourceId: ''
  });
  res.json({ suppressed: created === null, notification: created });
});

export default router;
