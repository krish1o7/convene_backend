// ===== CONVENE BACKEND: routes/history.js =====
// Conference History — browse past editions of an event as a timeline. This is a
// read-only board of curated, event-scoped editions (year, host city, theme,
// attendee count, highlight), surfaced newest-year-first so the most recent
// edition leads. Editions are public conference facts (not member-generated
// content), so any signed-in attendee may read them.
import express from 'express';
import ConferenceEdition from '../models/ConferenceEdition.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an edition for the client, keyed by `id`.
const historyEditionView = (e) => ({
  id: String(e._id),
  year: e.year,
  city: e.city,
  theme: e.theme || '',
  attendees: e.attendees || 0,
  highlight: e.highlight || ''
});

// GET /api/history?event=<id>
// Returns the event's editions, newest year first, each projected by `id`.
router.get('/', async (req, res) => {
  const event = req.query.event;
  if (!event) return res.status(400).json({ message: 'event query param required' });

  const editions = await ConferenceEdition.find({ event }).sort({ year: -1 }).lean();
  res.json(editions.map(historyEditionView));
});

export default router;
