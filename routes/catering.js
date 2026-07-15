// ===== CONVENE BACKEND: routes/catering.js =====
// Catering & Menus — the meal schedule for an event. List an event's catered
// services (breakfast, lunch, dinner, coffee breaks, receptions) in
// chronological order, each with its location, time window, and a menu of dishes
// carrying allergen / dietary tags. Read-only for attendees: there are no
// writes here. Demo fallback: the seeded program is dated in the past relative
// to "now", so if nothing is upcoming we still return the full schedule (rather
// than an empty list) so the screen is never blank during a demo.
import express from 'express';
import mongoose from 'mongoose';
import CateringService from '../models/CateringService.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a meal for the client, keyed by `id`, with its menu items flattened to
// plain { name, tags } objects.
const mealView = (m) => ({
  id: String(m._id),
  title: m.title,
  mealType: m.mealType,
  location: m.location || '',
  startTime: m.startTime,
  endTime: m.endTime || null,
  menuItems: (m.menuItems || []).map((item) => ({
    name: item.name,
    tags: item.tags || []
  })),
  createdAt: m.createdAt
});

// GET /?event=<id>  — an event's meals in chronological order. If nothing is
// upcoming (the seeded program's dates are not "today"), fall back to the full
// ordered schedule so the screen is never empty.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const meals = await CateringService.find({ event }).sort({ startTime: 1 }).lean();
  const now = new Date();
  const upcoming = meals.filter((m) => new Date(m.startTime) >= now);

  // Demo fallback: nothing upcoming — surface the whole schedule so the board
  // isn't empty (mirrors the live.js pattern).
  const shown = upcoming.length ? upcoming : meals;
  res.json(shown.map(mealView));
});

export default router;
