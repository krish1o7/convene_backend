// ===== CONVENE BACKEND: routes/briefing.js =====
// Daily Briefing — a personalized "Today at a glance" digest for the signed-in
// user. There is no Briefing model: the digest is composed on the fly from
// existing data (the user's saved/bookmarked sessions, the program, meetings,
// and the latest pinned announcement). Everything is read defensively — if a
// model or collection is absent or empty we fall back to zeros/nulls so the
// endpoint never 500s and the client always has something to render.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import SavedSession from '../models/SavedSession.js';
import Bookmark from '../models/Bookmark.js';
import Announcement from '../models/Announcement.js';
import Meeting from '../models/Meeting.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// A small rotation of helpful tips. The day-of-year picks one so the same tip
// shows all day but rotates across days without any stored state.
const TIPS = [
  'Block 15 minutes between sessions to jot notes while they are fresh.',
  'Say hello to one new person at every coffee break.',
  'Save sessions you care about so your agenda fills itself in.',
  'Sit near the front — questions are easier and speakers notice.',
  'Pin the rooms you need; the floor map is your friend.',
  'Follow up with the people you meet before you leave the venue.',
  'Hydrate and pace yourself — conferences are a marathon, not a sprint.'
];

// Shape a session for the "up next" card, keyed by `id`.
const sessionView = (s) => ({
  id: String(s._id),
  title: s.title,
  track: s.track || '',
  room: s.room || '',
  speakers: s.speakers || [],
  startTime: s.startTime,
  endTime: s.endTime
});

// Shape the latest pinned announcement, keyed by `id`.
const announcementView = (a) => ({
  id: String(a._id),
  title: a.title,
  body: a.body || '',
  pinned: !!a.pinned,
  createdAt: a.createdAt
});

// The bounds of "today" in server time, for the saved/meetings counts.
const dayBounds = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};

// GET /?event=  — compose the signed-in user's digest for an event. Every piece
// is best-effort: a missing collection or empty result degrades to zero/null.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const now = new Date();
  const { start, end } = dayBounds();

  // Next session: prefer the user's next saved session in this event; fall back
  // to the next session on the program. Both read defensively.
  let nextSession = null;
  try {
    const saved = await SavedSession.find({ user: me }).populate('session');
    const upcomingSaved = (saved || [])
      .map((s) => s.session)
      .filter((s) => s && String(s.event) === String(event) && s.startTime && new Date(s.startTime) >= now)
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    if (upcomingSaved.length) {
      nextSession = sessionView(upcomingSaved[0]);
    } else {
      const next = await Session.findOne({ event, startTime: { $gte: now } }).sort({ startTime: 1 });
      if (next) {
        nextSession = sessionView(next);
      } else {
        // Demo fallback: the seeded program's dates aren't "today" — surface the
        // program's opening session so the briefing's "Up next" is never empty.
        const first = await Session.findOne({ event }).sort({ startTime: 1 });
        if (first) nextSession = sessionView(first);
      }
    }
  } catch (_e) {
    nextSession = null;
  }

  // Saved today: bookmarks the user created today in this event.
  let savedToday = 0;
  try {
    savedToday = await Bookmark.countDocuments({
      user: me,
      event,
      createdAt: { $gte: start, $lt: end }
    });
  } catch (_e) {
    savedToday = 0;
  }

  // Meetings today: 1:1s for this user (as organizer or invitee) scheduled today.
  let meetingsToday = 0;
  try {
    meetingsToday = await Meeting.countDocuments({
      event,
      $or: [{ organizer: me }, { invitee: me }],
      slotTime: { $gte: start, $lt: end }
    });
  } catch (_e) {
    meetingsToday = 0;
  }

  // The latest pinned announcement for this event.
  let pinnedAnnouncement = null;
  try {
    const a = await Announcement.findOne({ event, pinned: true }).sort({ createdAt: -1 });
    if (a) pinnedAnnouncement = announcementView(a);
  } catch (_e) {
    pinnedAnnouncement = null;
  }

  // Tip of the day: rotate by day-of-year so it is stable within a day.
  const dayOfYear = Math.floor((start - new Date(start.getFullYear(), 0, 0)) / 86400000);
  const tip = TIPS[dayOfYear % TIPS.length];

  res.json({
    date: now,
    nextSession,
    savedToday,
    meetingsToday,
    pinnedAnnouncement,
    tip
  });
});

export default router;
