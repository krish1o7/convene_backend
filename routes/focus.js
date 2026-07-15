// ===== CONVENE BACKEND: routes/focus.js =====
// Focus Mode — an attendee's personal quiet-hours / focus preferences for an
// event. Everything here is owner-scoped: a user only ever reads or writes their
// own prefs (there is exactly one document per user + event). GET creates a
// defaults document lazily if the user has none yet. PUT saves the quiet-hours
// window and the "mute during my sessions" toggle. POST /log adds focused minutes
// from the in-app focus timer to today's running total. Membership of the event is
// required so prefs can only be set for an event the user has actually joined.
import express from 'express';
import mongoose from 'mongoose';
import FocusPrefs from '../models/FocusPrefs.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// A loose 'HH:MM' (24h) validator, used to sanitize the quiet-hours window.
const isHHMM = (s) =>
  typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// Shape a prefs document for the client, keyed by `id`.
const prefsView = (p) => ({
  id: String(p._id),
  quietStart: p.quietStart,
  quietEnd: p.quietEnd,
  muteDuringSessions: p.muteDuringSessions,
  focusMinutesToday: p.focusMinutesToday,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt
});

// GET /?event=  — the signed-in user's focus prefs for an event, creating a
// defaults document the first time. Owner-scoped: only ever the caller's prefs.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the user must belong to this event to have prefs for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use Focus Mode' });
  }

  // Create-if-missing atomically so concurrent first loads can't duplicate.
  const prefs = await FocusPrefs.findOneAndUpdate(
    { user: me, event },
    { $setOnInsert: { user: me, event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(prefsView(prefs));
});

// PUT /  {event, quietStart, quietEnd, muteDuringSessions}  — save the user's
// quiet-hours window and mute toggle. Owner only (one doc per user + event).
router.put('/', async (req, res) => {
  const me = req.user._id;
  const { event, quietStart, quietEnd, muteDuringSessions } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the user must belong to this event to set prefs for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use Focus Mode' });
  }

  // Only apply fields that are present and valid; leave the rest untouched.
  const update = {};
  if (quietStart !== undefined) {
    if (!isHHMM(quietStart)) return res.status(400).json({ message: 'quietStart must be HH:MM' });
    update.quietStart = quietStart;
  }
  if (quietEnd !== undefined) {
    if (!isHHMM(quietEnd)) return res.status(400).json({ message: 'quietEnd must be HH:MM' });
    update.quietEnd = quietEnd;
  }
  if (muteDuringSessions !== undefined) {
    update.muteDuringSessions = !!muteDuringSessions;
  }

  // Upsert the owner's single prefs document in one operation.
  const prefs = await FocusPrefs.findOneAndUpdate(
    { user: me, event },
    { $set: update, $setOnInsert: { user: me, event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(prefsView(prefs));
});

// POST /log  {event, minutes}  — add focused minutes from the timer to today's
// running total. Owner only; the increment is applied atomically.
router.post('/log', async (req, res) => {
  const me = req.user._id;
  const { event, minutes } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the user must belong to this event to log focus time for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use Focus Mode' });
  }

  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) {
    return res.status(400).json({ message: 'minutes must be a positive number' });
  }
  const add = Math.min(Math.floor(n), 24 * 60); // cap a single log at one day

  // Increment the owner's running total atomically, creating defaults if needed.
  const prefs = await FocusPrefs.findOneAndUpdate(
    { user: me, event },
    { $inc: { focusMinutesToday: add }, $setOnInsert: { user: me, event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(prefsView(prefs));
});

export default router;
