// ===== CONVENE BACKEND: routes/speakerfollow.js =====
// Speaker Following — per-speaker profiles you can follow for alerts. Speakers in
// this app live as name strings on Session documents (Session.speakers: [String]),
// so there is no Speaker collection; instead, a speaker "profile" is derived at
// read time by aggregating an event's sessions into the distinct set of speaker
// names, each annotated with how many talks they have, their session titles, and
// whether the signed-in user follows them. Following is recorded as a
// (user, event, speakerName) edge in SpeakerFollow and toggled here, idempotent
// per direction.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import SpeakerFollow from '../models/SpeakerFollow.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a derived speaker profile for the client, annotated for the signed-in
// user. There is no document `_id` here (speakers aren't a collection), so the
// stable name doubles as the client `id`.
const speakerView = (name, titles, following) => ({
  id: name,
  speakerName: name,
  sessionCount: titles.length,
  sessionTitles: titles,
  following
});

// GET /?event=  — the distinct speakers across an event's sessions, each with a
// talk count, their session titles, and whether I follow them. Sorted by most
// talks first (ties broken alphabetically) so the marquee speakers lead.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Aggregate the event's sessions into a map of speakerName -> session titles.
  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();
  const byName = new Map();
  for (const s of sessions) {
    for (const raw of s.speakers || []) {
      const name = (raw || '').trim();
      if (!name) continue;
      if (!byName.has(name)) byName.set(name, []);
      if (s.title) byName.get(name).push(s.title);
    }
  }

  // Which of these speakers do I already follow? One query, set membership test.
  const follows = await SpeakerFollow.find({ user: me, event }).lean();
  const followed = new Set(follows.map((f) => f.speakerName));

  const speakers = Array.from(byName.entries())
    .map(([name, titles]) => speakerView(name, titles, followed.has(name)))
    .sort((a, b) =>
      b.sessionCount - a.sessionCount ||
      a.speakerName.localeCompare(b.speakerName)
    );

  res.json(speakers);
});

// POST /toggle  {speakerName, event}  — toggle following a speaker (idempotent
// per direction). Requires the requester to be a member of the event so follows
// can't be created against events you haven't joined. The speaker name is
// validated against the event's actual session speakers so phantom follows can't
// be planted.
router.post('/toggle', async (req, res) => {
  const me = req.user._id;
  const { speakerName, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const name = (speakerName || '').trim();
  if (!name) return res.status(400).json({ message: 'Speaker name required' });

  // Authorization: only members of the event may follow its speakers (no
  // cross-event manipulation).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to follow speakers' });
  }

  // Validate the speaker actually exists in this event's program so follows map
  // to a real, derivable profile.
  const exists = await Session.exists({ event, speakers: name });
  if (!exists) {
    return res.status(404).json({ message: 'Speaker not found in this event' });
  }

  // Toggle the follow edge. Try to remove first; if nothing was removed, the user
  // wasn't following, so create the edge. Each branch is a single atomic write,
  // and the unique (user, event, speakerName) index keeps it idempotent under
  // concurrent taps (a duplicate create simply collapses to the existing row).
  const removed = await SpeakerFollow.findOneAndDelete({ user: me, event, speakerName: name });
  let following;
  if (removed) {
    following = false;
  } else {
    try {
      await SpeakerFollow.create({ user: me, event, speakerName: name });
    } catch (err) {
      // Ignore a duplicate-key race (another concurrent follow won); the edge
      // exists either way.
      if (err && err.code !== 11000) throw err;
    }
    following = true;
  }

  // Re-derive this speaker's profile so the client gets the same shape as GET.
  const sessions = await Session.find({ event, speakers: name }).sort({ startTime: 1 }).lean();
  const titles = sessions.map((s) => s.title).filter(Boolean);
  res.json(speakerView(name, titles, following));
});

export default router;
