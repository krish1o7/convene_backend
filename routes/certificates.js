// ===== CONVENE BACKEND: routes/certificates.js =====
// Attendance certificate. No new model — derives the certificate purely from
// the authenticated user, the requested event, and how many sessions they saved.
import express from 'express';
import User from '../models/User.js';
import Event from '../models/Event.js';
import Session from '../models/Session.js';
import SavedSession from '../models/SavedSession.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// GET /api/certificates/me?event=<eventId>
// → { attendeeName, eventName, sessionsAttended, issuedAt }
router.get('/me', async (req, res) => {
  try {
    const eventId = req.query.event;
    if (!eventId) return res.status(400).json({ message: 'event query param is required' });

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ message: 'Event not found' });

    // Count the user's saved sessions that belong to this event. SavedSession
    // has no event field, so we resolve the event's session ids first.
    const sessionIds = await Session.find({ event: eventId }).distinct('_id');
    const sessionsAttended = sessionIds.length
      ? await SavedSession.countDocuments({ user: req.user._id, session: { $in: sessionIds } })
      : await SavedSession.countDocuments({ user: req.user._id });

    res.json({
      attendeeName: req.user.name,
      eventName: event.name,
      sessionsAttended,
      issuedAt: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not generate certificate' });
  }
});

export default router;
