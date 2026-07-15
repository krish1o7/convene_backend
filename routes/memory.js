// ===== CONVENE BACKEND: routes/memory.js =====
// Post-event value: session-tied notes, on-demand content, feedback, and an
// auto recap. This is the "the event keeps living after it ends" bet.
import express from 'express';
import Note from '../models/Note.js';
import ContentAsset from '../models/ContentAsset.js';
import Feedback from '../models/Feedback.js';
import SavedSession from '../models/SavedSession.js';
import Connection from '../models/Connection.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// --- Notes ---
router.get('/notes', async (req, res) => {
  const notes = await Note.find({ user: req.user._id }).populate('session');
  res.json(notes
    .filter((n) => n.session)
    .map((n) => ({ session: String(n.session._id), title: n.session.title, body: n.body, updatedAt: n.updatedAt })));
});

router.get('/notes/:sessionId', async (req, res) => {
  const note = await Note.findOne({ user: req.user._id, session: req.params.sessionId });
  res.json({ body: note ? note.body : '' });
});

router.put('/notes/:sessionId', async (req, res) => {
  const { body = '' } = req.body || {};
  const note = await Note.findOneAndUpdate(
    { user: req.user._id, session: req.params.sessionId },
    { $set: { body } },
    { new: true, upsert: true }
  );
  res.json({ body: note.body });
});

// --- On-demand content ---
router.get('/content', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const assets = await ContentAsset.find(filter).sort({ createdAt: -1 });
  res.json(assets);
});

// --- Feedback ---
router.get('/feedback/:sessionId', async (req, res) => {
  const fb = await Feedback.findOne({ user: req.user._id, session: req.params.sessionId });
  res.json(fb ? { rating: fb.rating, comment: fb.comment } : { rating: 0, comment: '' });
});

router.put('/feedback/:sessionId', async (req, res) => {
  const { rating, comment = '' } = req.body || {};
  if (!rating || rating < 1 || rating > 5) return res.status(400).json({ message: 'rating 1-5 required' });
  const fb = await Feedback.findOneAndUpdate(
    { user: req.user._id, session: req.params.sessionId },
    { $set: { rating, comment } },
    { new: true, upsert: true }
  );
  res.json({ rating: fb.rating, comment: fb.comment });
});

// --- Recap: an auto summary of the user's conference ---
router.get('/recap', async (req, res) => {
  const me = String(req.user._id);
  const saved = await SavedSession.find({ user: me }).populate('session');
  const sessions = saved.map((s) => s.session).filter(Boolean);
  const connections = await Connection.countDocuments({
    status: 'accepted',
    $or: [{ requester: me }, { recipient: me }]
  });
  const notes = await Note.countDocuments({ user: me });

  // Most-attended tracks, for a "your conference was mostly about X" line.
  const trackCounts = {};
  for (const s of sessions) {
    const t = s.track || 'General';
    trackCounts[t] = (trackCounts[t] || 0) + 1;
  }
  const topTracks = Object.entries(trackCounts).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 3);

  res.json({
    sessionsSaved: sessions.length,
    connections,
    notes,
    topTracks,
    sessions: sessions.map((s) => ({ id: String(s._id), title: s.title, track: s.track }))
  });
});

export default router;
