// ===== CONVENE BACKEND: routes/info.js =====
// Travel & Venue Info — the event's practical guidance pages (how to get there,
// where rooms are, food options, general notes). Read by every attendee; written
// by organizers. Pages come back already ordered so the client can group them by
// category without re-sorting.
import express from 'express';
import InfoPage from '../models/InfoPage.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['travel', 'venue', 'food', 'general'];

// GET /api/info?event=
// All info pages for an event, ordered by category then explicit `order` then
// title — a deterministic sequence the client renders as grouped cards.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const pages = await InfoPage.find(filter).sort({ category: 1, order: 1, title: 1 });
  res.json(pages);
});

// POST /api/info  { event, title, icon, body, category, order }
// Organizer composer action — append (or insert, via `order`) an info page.
router.post('/', async (req, res) => {
  const { event, title, icon, body, category, order } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!title || !title.trim()) return res.status(400).json({ message: 'title is required' });
  if (category && !CATEGORIES.includes(category)) {
    return res.status(400).json({ message: 'invalid category' });
  }

  const page = await InfoPage.create({
    event,
    title: title.trim(),
    icon: (icon && icon.trim()) || 'info.circle',
    body: (body || '').trim(),
    category: category || 'general',
    order: Number.isFinite(order) ? order : 0
  });
  res.status(201).json(page);
});

export default router;
