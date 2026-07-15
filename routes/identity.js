// ===== CONVENE BACKEND: routes/identity.js =====
// Pronouns & Pronunciation — an attendee's identity preferences for an event:
// how to say their name and the pronouns they want shown to others. Each record
// is owner-scoped (one per user + event) and is created lazily from the signed-in
// user's profile the first time they open it, so there is always something to
// show. The owner can edit their prefs; the "directory" endpoint lists other
// attendees who chose to share theirs publicly.
import express from 'express';
import mongoose from 'mongoose';
import IdentityPrefs from '../models/IdentityPrefs.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape the signed-in user's own prefs for the client, keyed by `id`.
const prefsView = (p) => ({
  id: String(p._id),
  pronouns: p.pronouns || '',
  phoneticName: p.phoneticName || '',
  pronunciationNote: p.pronunciationNote || '',
  sharePublicly: !!p.sharePublicly,
  createdAt: p.createdAt
});

// Shape a directory entry for another attendee who shared publicly, annotated
// with their display name.
const directoryView = (p) => ({
  id: String(p._id),
  name: (p.user && p.user.name) || 'Member',
  pronouns: p.pronouns || '',
  phoneticName: p.phoneticName || '',
  pronunciationNote: p.pronunciationNote || ''
});

// Find the signed-in user's prefs for an event, creating a default from their
// profile if they don't have one yet.
const ensurePrefs = async (user, event) => {
  let prefs = await IdentityPrefs.findOne({ user: user._id, event });
  if (!prefs) {
    prefs = await IdentityPrefs.create({
      user: user._id,
      event,
      pronouns: '',
      phoneticName: user.name || '',
      pronunciationNote: '',
      sharePublicly: false
    });
  }
  return prefs;
};

// GET /?event=  — the signed-in user's own prefs for an event, created from
// their profile if they don't exist yet.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const prefs = await ensurePrefs(req.user, event);
  res.json(prefsView(prefs));
});

// PUT /  {event, pronouns, phoneticName, pronunciationNote, sharePublicly}  —
// edit the signed-in user's prefs for an event. Owner only (keyed by user).
router.put('/', async (req, res) => {
  const { event, pronouns, phoneticName, pronunciationNote, sharePublicly } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const prefs = await ensurePrefs(req.user, event);

  if (pronouns !== undefined) prefs.pronouns = String(pronouns).trim();
  if (phoneticName !== undefined) prefs.phoneticName = String(phoneticName).trim();
  if (pronunciationNote !== undefined) prefs.pronunciationNote = String(pronunciationNote).trim();
  if (sharePublicly !== undefined) prefs.sharePublicly = !!sharePublicly;

  await prefs.save();
  res.json(prefsView(prefs));
});

// GET /directory?event=  — other attendees who set sharePublicly true for the
// event, newest first, each annotated with their display name.
router.get('/directory', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const others = await IdentityPrefs.find({
    event,
    sharePublicly: true,
    user: { $ne: req.user._id }
  })
    .sort({ updatedAt: -1 })
    .populate('user', 'name');

  res.json(others.filter((p) => p.user).map(directoryView));
});

export default router;
