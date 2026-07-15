// ===== CONVENE BACKEND: routes/recapdigest.js =====
// Recap Digest — an end-of-day, backward-looking summary for the signed-in user
// (distinct from the morning-forward Daily Briefing). It composes "what happened
// today + what you did" from existing collections rather than storing a feed:
//   - sessions you checked into today
//   - new connections you made today (requests you sent or accepted today)
//   - private notes you took today
//   - announcements organizers posted today
//   - your saved highlight of the day (the one piece of self-authored state)
// Every collection is read defensively — a missing or empty collection simply
// contributes 0 — so the digest always renders even before any activity. The
// member-generated counts and the day's announcements are gated on EventMembership
// so only attendees of the event can read them; the highlight is owner-private.
import express from 'express';
import mongoose from 'mongoose';
import SessionCheckin from '../models/SessionCheckin.js';
import Connection from '../models/Connection.js';
import Note from '../models/Note.js';
import Announcement from '../models/Announcement.js';
import Session from '../models/Session.js';
import RecapDigestHighlight from '../models/RecapDigest.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The YYYY-MM-DD string for a date in the server's timezone — used both to key
// the saved highlight and to label the digest's dated header.
const dayKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Read a count defensively: any failure (missing collection, bad index) yields 0
// rather than failing the whole digest.
const safeCount = async (model, query) => {
  try {
    return await model.countDocuments(query);
  } catch {
    return 0;
  }
};

// Shape a single announcement Card for the client.
const recapAnnouncementView = (a) => ({
  id: String(a._id),
  title: a.title,
  body: a.body || '',
  pinned: !!a.pinned,
  createdAt: a.createdAt
});

// GET /?event=<id>  — compose this user's end-of-day recap for the event.
// Returns the dated day, the three headline counts (checked-in, met, noted), the
// day's announcements, and the user's saved highlight (empty string if none).
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Member-generated reads (your activity within the event, the event's
  // announcements) require membership of the event.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see your recap' });
  }

  // The bounds of "today" in server time: [startOfDay, endOfDay).
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const today = dayKey(now);
  const todayRange = { $gte: start, $lt: end };

  // Sessions you checked into today (verified attendance for this event).
  const checkedIn = await safeCount(SessionCheckin, {
    user: me,
    event,
    ts: todayRange
  });

  // New connections you made today: requests you sent today, or requests you
  // responded to (accepted) today. Scoped to this event.
  const connectionsMade = await safeCount(Connection, {
    event,
    $or: [
      { requester: me, createdAt: todayRange },
      { recipient: me, status: 'accepted', respondedAt: todayRange }
    ]
  });

  // Notes you took today, restricted to this event's sessions so the count
  // reflects only today's program. Read the event's session ids defensively.
  let notesTaken = 0;
  try {
    const sessionIds = await Session.find({ event }).distinct('_id');
    if (sessionIds.length) {
      notesTaken = await safeCount(Note, {
        user: me,
        session: { $in: sessionIds },
        updatedAt: todayRange
      });
    }
  } catch {
    notesTaken = 0;
  }

  // Announcements posted today for this event, pinned first then newest.
  let announcements = [];
  try {
    const docs = await Announcement.find({ event, createdAt: todayRange })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(20);
    announcements = docs.map(recapAnnouncementView);
  } catch {
    announcements = [];
  }

  // Your saved highlight of the day (owner-private; empty string if unset).
  let highlight = '';
  try {
    const saved = await RecapDigestHighlight.findOne({ user: me, event, day: today });
    if (saved) highlight = saved.text || '';
  } catch {
    highlight = '';
  }

  res.json({
    day: today,
    checkedIn,
    connectionsMade,
    notesTaken,
    announcements,
    highlight
  });
});

// PUT /highlight  {text}  — save (or clear) the user's highlight for today.
// Owner-private and idempotent: upserts the one highlight per (user, event, day).
router.put('/highlight', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to save a highlight' });
  }

  const text = ((req.body || {}).text || '').toString().trim().slice(0, 400);
  const today = dayKey(new Date());

  const saved = await RecapDigestHighlight.findOneAndUpdate(
    { user: me, event, day: today },
    { $set: { text } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json({ day: today, highlight: saved.text || '' });
});

export default router;
