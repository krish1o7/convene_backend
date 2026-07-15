// ===== CONVENE BACKEND: routes/live.js =====
// Real-time "Live Now" board for an event: which sessions are running right
// now, and which start within the next hour. Uses server time so the board is
// always current without any client-side clock trust.
import express from 'express';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const SOON_WINDOW_MS = 60 * 60 * 1000; // "up next" = starts within 60 minutes

// GET /api/live?event=<id>
// Returns { now, next } where:
//   now  = sessions whose [startTime, endTime) contains the current moment
//   next = upcoming sessions starting within the next 60 minutes
// Demo fallback: if nothing is live AND nothing starts soon, surface the single
// earliest upcoming session as `next` so the board is never empty during a demo.
router.get('/', async (req, res) => {
  const event = req.query.event;
  if (!event) return res.status(400).json({ message: 'event query param required' });

  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();
  const now = new Date();
  const soonCutoff = new Date(now.getTime() + SOON_WINDOW_MS);

  const live = [];
  const next = [];
  for (const s of sessions) {
    const start = new Date(s.startTime);
    const end = new Date(s.endTime);
    if (start <= now && end > now) {
      live.push(s);
    } else if (start > now && start <= soonCutoff) {
      next.push(s);
    }
  }

  live.sort((a, b) => new Date(a.endTime) - new Date(b.endTime));
  next.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // Demo fallback: nothing live or soon (e.g. the seeded program's dates are not
  // "today") — surface the first few program sessions so the board isn't empty.
  if (live.length === 0 && next.length === 0) {
    const upcoming = sessions.filter((s) => new Date(s.startTime) > now).slice(0, 5);
    next.push(...(upcoming.length ? upcoming : sessions.slice(0, 5)));
  }

  res.json({ now: live, next });
});

export default router;
