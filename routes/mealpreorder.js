// ===== CONVENE BACKEND: routes/mealpreorder.js =====
// Meal Preorder — attendees pre-commit a meal choice ahead of time so catering
// can plan, dietary-aware. The board lists an event's meal slots (soonest first,
// falling back to the earliest when none are upcoming), each projected with its
// options (name + dietary tags) and the signed-in user's current pick for that
// slot. Choosing upserts the user's single choice for a slot — re-choosing
// replaces it rather than stacking. Reading the board and committing a choice
// both require EventMembership, so only attendees of an event can see or shape
// its catering counts.
import express from 'express';
import mongoose from 'mongoose';
import MealPreorderSlot from '../models/MealPreorderSlot.js';
import MealPreorderChoice from '../models/MealPreorderChoice.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape one option for the client (name + dietary tags for the Pills).
const optionView = (o) => ({
  key: o.key,
  name: o.name,
  tags: o.tags || []
});

// Shape a meal slot for the client, annotated with the signed-in user's current
// pick (`myChoice` is the chosen optionKey, or null if they haven't committed).
const slotView = (s, myChoiceKey) => ({
  id: String(s._id),
  mealLabel: s.mealLabel,
  startTime: s.startTime,
  options: (s.options || []).map(optionView),
  myChoice: myChoiceKey || null
});

// GET /?event=  — an event's meal slots, soonest first. Falls back to the
// earliest slots when none are upcoming so the board is never empty during a
// demo whose seeded meal dates are not "today". Reading requires EventMembership.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its meal board (it
  // reflects member-generated catering commitments).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view meal preorders' });
  }

  const all = await MealPreorderSlot.find({ event }).sort({ startTime: 1 });
  const now = new Date();
  let slots = all.filter((s) => new Date(s.startTime) >= now);
  // Date fallback: nothing upcoming — surface the earliest slots so the board
  // isn't empty (mirrors routes/live.js).
  if (slots.length === 0) slots = all;

  // Resolve the user's existing choices for these slots in one query, then map
  // each slot to its chosen optionKey.
  const ids = slots.map((s) => s._id);
  const choices = await MealPreorderChoice.find({ user: me, slot: { $in: ids } });
  const choiceBySlot = {};
  for (const c of choices) choiceBySlot[String(c.slot)] = c.optionKey;

  res.json(slots.map((s) => slotView(s, choiceBySlot[String(s._id)])));
});

// POST /:slotId/choose  {optionKey}  — upsert the signed-in user's single choice
// for a meal slot. Re-choosing replaces the previous pick. Requires
// EventMembership of the slot's event, and the optionKey must be a real option
// on that slot (so catering counts stay meaningful).
router.post('/:slotId/choose', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.slotId)) {
    return res.status(400).json({ message: 'Invalid slot' });
  }
  const { optionKey } = req.body || {};
  if (!optionKey || !String(optionKey).trim()) {
    return res.status(400).json({ message: 'optionKey required' });
  }

  const slot = await MealPreorderSlot.findById(req.params.slotId);
  if (!slot) return res.status(404).json({ message: 'Slot not found' });

  // Authorization: only attendees of the slot's event may commit a choice.
  const member = await EventMembership.findOne({ user: me, event: slot.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to preorder a meal' });
  }

  // The choice must reference a real option on this slot.
  const key = String(optionKey).trim();
  const valid = (slot.options || []).some((o) => o.key === key);
  if (!valid) {
    return res.status(400).json({ message: 'Unknown option for this slot' });
  }

  // Upsert the user's single choice for this slot (re-choosing replaces it). The
  // unique (user, slot) index makes this one-to-one and race-safe.
  const choice = await MealPreorderChoice.findOneAndUpdate(
    { user: me, slot: slot._id },
    { $set: { optionKey: key, event: slot.event }, $setOnInsert: { user: me, slot: slot._id } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(slotView(slot, choice.optionKey));
});

export default router;
