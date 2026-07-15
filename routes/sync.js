// ===== CONVENE BACKEND: routes/sync.js =====
// Offline & Sync Center status surface. The client periodically asks "how much of
// this event have I cached?" so it can show a reassuring offline summary. We answer
// with cheap countDocuments rolls across the content the app keeps available without
// signal — sessions (the program), speakers, sponsors, and announcements — plus a
// server-side `lastUpdated` ISO timestamp the client stores as its last-synced mark.
// Speakers aren't their own collection: a "speaker" is a distinct name appearing in
// any session's `speakers` array, so we count distinct names for that event.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import Sponsor from '../models/Sponsor.js';
import Announcement from '../models/Announcement.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// GET /status?event=  — cacheable content counts for an event, plus the moment
// this snapshot was computed. Everything here is read-only and idempotent.
router.get('/status', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const [sessions, speakerNames, sponsors, announcements] = await Promise.all([
    Session.countDocuments({ event }),
    Session.distinct('speakers', { event }),
    Sponsor.countDocuments({ event }),
    Announcement.countDocuments({ event })
  ]);

  // Distinct speaker names, ignoring blanks left in the array.
  const speakers = (speakerNames || []).filter((n) => n && String(n).trim()).length;

  res.json({
    sessions,
    speakers,
    sponsors,
    announcements,
    lastUpdated: new Date().toISOString()
  });
});

export default router;
