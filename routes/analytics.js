// ===== CONVENE BACKEND: routes/analytics.js =====
// Organizer analytics. A single read-only dashboard endpoint that aggregates the
// activity an event already produces — no new model, no new writes. Everything is
// scoped to one event via the sessions that belong to it, so the numbers describe
// "this conference" rather than the whole platform.
import express from 'express';
import Session from '../models/Session.js';
import SavedSession from '../models/SavedSession.js';
import Connection from '../models/Connection.js';
import Message from '../models/Message.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// GET /api/analytics/overview?event=<eventId>
// Returns the headline metrics and a most-saved-sessions leaderboard for one event.
router.get('/overview', async (req, res) => {
  const eventId = req.query.event;
  if (!eventId) return res.status(400).json({ message: 'event query param required' });

  // All sessions for this event; the ids anchor every per-session aggregation.
  const sessions = await Session.find({ event: eventId }).select('_id title');
  const sessionIds = sessions.map((s) => s._id);
  const titleById = new Map(sessions.map((s) => [String(s._id), s.title]));

  // Saves grouped by session, counted. Drives both totalSaves and the leaderboard.
  const savesBySession = sessionIds.length
    ? await SavedSession.aggregate([
        { $match: { session: { $in: sessionIds } } },
        { $group: { _id: '$session', saves: { $sum: 1 } } }
      ])
    : [];

  const totalSaves = savesBySession.reduce((sum, row) => sum + row.saves, 0);

  const topSessions = savesBySession
    .map((row) => ({ title: titleById.get(String(row._id)) || 'Untitled', saves: row.saves }))
    .sort((a, b) => b.saves - a.saves)
    .slice(0, 5);

  // Registrations / check-in: there is no separate registration model, so we treat
  // anyone who has acted inside this event as registered, and anyone who has saved a
  // session as "checked in" (engaged on the ground). distinct() de-duplicates users.
  const [savedUserIds, connRequesters, connRecipients, msgSenders] = await Promise.all([
    sessionIds.length ? SavedSession.distinct('user', { session: { $in: sessionIds } }) : [],
    Connection.distinct('requester', { event: eventId }),
    Connection.distinct('recipient', { event: eventId }),
    Message.distinct('sender', { event: eventId })
  ]);

  const registrants = new Set(
    [...savedUserIds, ...connRequesters, ...connRecipients, ...msgSenders].map(String)
  );

  // Counts run in parallel; all scoped to this event.
  const [connectionsMade, messagesSent] = await Promise.all([
    Connection.countDocuments({ event: eventId, status: 'accepted' }),
    Message.countDocuments({ event: eventId })
  ]);

  res.json({
    registrations: registrants.size,
    checkedIn: savedUserIds.length,
    sessions: sessions.length,
    totalSaves,
    connectionsMade,
    messagesSent,
    topSessions
  });
});

export default router;
