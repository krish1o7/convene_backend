// ===== CONVENE BACKEND: routes/sessionreplay.js =====
// Session Replay — an on-demand library of recorded sessions for an event (distinct
// from the live Virtual Hub). Browse the catalog, each replay annotated with the
// signed-in user's own watch progress, and report progress as you watch. The
// catalog is shared and read-only for attendees; progress is owner-private and
// upserted into SessionReplayProgress. Reading the library and reporting progress
// both require event membership, since this is member-scoped event content.
import express from 'express';
import mongoose from 'mongoose';
import SessionReplay from '../models/SessionReplay.js';
import SessionReplayProgress from '../models/SessionReplayProgress.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a replay for the client, annotated with the signed-in user's percent watched.
const replayView = (r, percentWatched) => ({
  id: String(r._id),
  sessionTitle: r.sessionTitle,
  speakerName: r.speakerName,
  durationMin: r.durationMin,
  videoUrl: r.videoUrl,
  thumbnailLabel: r.thumbnailLabel || '',
  percentWatched: percentWatched,
  createdAt: r.createdAt
});

// GET /?event=  — the event's replay library, newest first, each annotated with
// the signed-in user's own watch progress. Requires event membership.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may browse its replay library
  // (member-generated / member-scoped event content).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view session replays' });
  }

  const replays = await SessionReplay.find({ event }).sort({ createdAt: -1 });

  // Pull the user's progress for these replays in one query, keyed by replay id.
  const progresses = await SessionReplayProgress.find({
    user: me,
    replay: { $in: replays.map((r) => r._id) }
  });
  const byReplay = new Map(progresses.map((p) => [String(p.replay), p.percentWatched]));

  res.json(replays.map((r) => replayView(r, byReplay.get(String(r._id)) || 0)));
});

// POST /:id/progress  {percent}  — upsert the signed-in user's watch progress for
// a replay. Progress is a high-water mark clamped into [0, 100]. Requires event
// membership in the replay's event.
router.post('/:id/progress', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid replay' });
  }
  const replay = await SessionReplay.findById(req.params.id);
  if (!replay) return res.status(404).json({ message: 'Replay not found' });

  // Authorization: only members of the replay's event may record progress.
  const member = await EventMembership.findOne({ user: me, event: replay.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to track session replays' });
  }

  const { percent } = req.body || {};
  const n = Number(percent);
  if (!Number.isFinite(n)) {
    return res.status(400).json({ message: 'Valid percent required' });
  }
  const safePercent = Math.max(0, Math.min(100, Math.round(n)));

  // Upsert the single (user, replay) progress row atomically. The high-water mark
  // is enforced via $max so out-of-order or stale reports never rewind progress.
  const updated = await SessionReplayProgress.findOneAndUpdate(
    { user: me, replay: replay._id },
    {
      $max: { percentWatched: safePercent },
      $setOnInsert: { user: me, event: replay.event, replay: replay._id }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(replayView(replay, updated.percentWatched));
});

export default router;
