// ===== CONVENE BACKEND: routes/icebreakers.js =====
// Networking Icebreakers — conversation-starter prompts inside an event, used to
// break the ice with someone new. Browse an event's prompts (optionally filtered
// by category), each annotated for the signed-in user with its favorite count and
// whether they've favorited it. Favoriting is a toggleable set, so it's
// idempotent per direction and counts each person exactly once. A "prompt of the
// moment" endpoint returns one rotating prompt without relying on Math.random
// (which is unavailable here): it picks via a deterministic rotating index derived
// from how many prompts the user has already favorited, modulo the deck size — so
// the more you favorite, the more the featured prompt advances.
import express from 'express';
import mongoose from 'mongoose';
import Icebreaker from '../models/Icebreaker.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const CATEGORIES = ['research', 'career', 'fun', 'deep'];

// Shape a prompt for the client, annotated for the signed-in user.
const icebreakerView = (p, me) => ({
  id: String(p._id),
  text: p.text,
  category: p.category,
  favoriteCount: (p.favoritedBy || []).length,
  favorited: (p.favoritedBy || []).some((u) => String(u) === me),
  createdAt: p.createdAt
});

// GET /?event=&category=  — an event's prompts, newest first, optionally scoped
// to a single category, each with its favorite count and whether I've favorited
// it. Reading member-generated favorites requires membership of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, category } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its icebreaker deck
  // (favorites are member-generated content).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see icebreakers' });
  }

  const query = { event };
  if (category && CATEGORIES.includes(category)) query.category = category;

  const prompts = await Icebreaker.find(query).sort({ createdAt: -1 });
  res.json(prompts.map((p) => icebreakerView(p, me)));
});

// GET /random?event=  — the "prompt of the moment". Returns one prompt picked via
// a deterministic rotating index (NOT Math.random): the user's total favorite
// count modulo the deck size. Falls back to the whole deck and a stable starting
// point so there is always something to show.
router.get('/random', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may pull a prompt.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see icebreakers' });
  }

  const prompts = await Icebreaker.find({ event }).sort({ createdAt: 1 });
  if (prompts.length === 0) {
    return res.status(404).json({ message: 'No icebreakers yet' });
  }

  // Rotate through the deck based on how many prompts the user has favorited so
  // far (a stable, advancing index) rather than random selection.
  const favoritedCount = await Icebreaker.countDocuments({
    event,
    favoritedBy: req.user._id
  });
  const index = (favoritedCount + prompts.length) % prompts.length;
  res.json(icebreakerView(prompts[index], me));
});

// POST /:id/favorite  — toggle your favorite on a prompt (idempotent per
// direction). Requires membership of the prompt's event.
router.post('/:id/favorite', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid icebreaker' });
  }
  const prompt = await Icebreaker.findById(req.params.id);
  if (!prompt) return res.status(404).json({ message: 'Icebreaker not found' });

  // Authorization: only attendees of the prompt's event may favorite it.
  const member = await EventMembership.findOne({ user: req.user._id, event: prompt.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to favorite icebreakers' });
  }

  const already = prompt.favoritedBy.some((u) => String(u) === me);
  if (already) {
    prompt.favoritedBy = prompt.favoritedBy.filter((u) => String(u) !== me);
  } else {
    prompt.favoritedBy.push(req.user._id);
  }
  await prompt.save();
  res.json(icebreakerView(prompt, me));
});

export default router;
