// ===== CONVENE BACKEND: routes/survivalkit.js =====
// Conference Survival Kit — a curated checklist of essentials every attendee
// should bring or do, with personal check-off. The kit catalog is a fixed,
// server-defined list (a reusable water bottle, a portable charger, business
// cards, comfortable shoes, snacks, a note-taking setup, …); each item carries a
// friendly "why it matters" tip and an SF Symbol for the iOS card. The catalog is
// annotated for the signed-in user with whether they've checked each item off,
// drawn from their owner-scoped SurvivalKitProgress document for the event.
// Checking is a per-item toggle and owner-scoped — only the signed-in user can
// read or mutate their own progress.
import express from 'express';
import mongoose from 'mongoose';
import SurvivalKitProgress from '../models/SurvivalKitProgress.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The static survival-kit catalog. Server-owned so every attendee sees the same
// curated essentials; `key` is the stable identifier persisted in checkedItems.
const SURVIVAL_KIT_CATALOG = [
  {
    key: 'water-bottle',
    title: 'Reusable water bottle',
    tip: 'Venues get warm and talks run long — staying hydrated keeps your focus sharp. Refill stations beat the queue at the coffee bar.',
    symbol: 'drop.fill'
  },
  {
    key: 'portable-charger',
    title: 'Portable charger',
    tip: 'Your phone is your badge, map, schedule, and note-taker. A power bank means you never miss a session swapping it for an outlet.',
    symbol: 'battery.100.bolt'
  },
  {
    key: 'business-cards',
    title: 'Business cards',
    tip: 'Connections happen in hallways, not just sessions. Cards (or a ready QR profile) make the follow-up effortless.',
    symbol: 'person.crop.rectangle.stack.fill'
  },
  {
    key: 'comfortable-shoes',
    title: 'Comfortable shoes',
    tip: 'You will walk far more than you expect between rooms, booths, and socials. Comfortable feet keep you in the room longer.',
    symbol: 'shoeprints.fill'
  },
  {
    key: 'snacks',
    title: 'Snacks',
    tip: 'Catering gaps and back-to-back talks are real. A few snacks keep your energy up so you are present, not hangry.',
    symbol: 'takeoutbag.and.cup.and.straw.fill'
  },
  {
    key: 'note-setup',
    title: 'Note-taking setup',
    tip: 'A notebook or a notes app you trust means insights stick. Capture the takeaway and the speaker while it is fresh.',
    symbol: 'square.and.pencil'
  },
  {
    key: 'layers',
    title: 'A light layer',
    tip: 'Conference halls swing from freezing AC to packed-room warm. A light jacket lets you stay comfortable anywhere.',
    symbol: 'tshirt.fill'
  },
  {
    key: 'plan-three',
    title: 'Pick three must-see sessions',
    tip: 'The agenda is overwhelming. Choosing three priorities ahead of time means you leave having seen what mattered to you.',
    symbol: 'star.fill'
  }
];

// Shape one catalog item for the client, annotated with the user's checked state.
const survivalKitItemView = (item, checkedSet) => ({
  key: item.key,
  title: item.title,
  tip: item.tip,
  symbol: item.symbol,
  checked: checkedSet.has(item.key)
});

// Load (or default) the signed-in user's progress for an event. Owner-scoped: a
// progress document is only ever read for the requesting user.
const loadCheckedSet = async (userId, eventId) => {
  const progress = await SurvivalKitProgress.findOne({ user: userId, event: eventId });
  return new Set(progress ? progress.checkedItems : []);
};

// GET /?event=  — the survival-kit catalog, each item annotated with whether the
// signed-in user has checked it off. Owner-scoped (only your own progress).
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const checkedSet = await loadCheckedSet(me, event);
  const items = SURVIVAL_KIT_CATALOG.map((item) => survivalKitItemView(item, checkedSet));
  const checkedCount = items.filter((i) => i.checked).length;
  res.json({
    total: SURVIVAL_KIT_CATALOG.length,
    checkedCount,
    items
  });
});

// POST /toggle/:key  {event}  — toggle one catalog item checked/unchecked for the
// signed-in user (idempotent per direction). Owner-scoped: only the requesting
// user's progress is ever touched. The whole annotated catalog is returned so the
// client can refresh its header and cards in one round-trip.
router.post('/toggle/:key', async (req, res) => {
  const me = req.user._id;
  const { key } = req.params;
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Only known catalog items can be toggled — keeps checkedItems clean.
  const known = SURVIVAL_KIT_CATALOG.find((i) => i.key === key);
  if (!known) {
    return res.status(404).json({ message: 'Unknown survival-kit item' });
  }

  // Ensure the owner's progress document exists (one per user + event).
  const progress = await SurvivalKitProgress.findOneAndUpdate(
    { user: me, event },
    { $setOnInsert: { user: me, event, checkedItems: [] } },
    { new: true, upsert: true }
  );

  const already = progress.checkedItems.includes(key);
  const updated = await SurvivalKitProgress.findOneAndUpdate(
    { user: me, event },
    already ? { $pull: { checkedItems: key } } : { $addToSet: { checkedItems: key } },
    { new: true }
  );

  const checkedSet = new Set(updated ? updated.checkedItems : []);
  const items = SURVIVAL_KIT_CATALOG.map((item) => survivalKitItemView(item, checkedSet));
  const checkedCount = items.filter((i) => i.checked).length;
  res.json({
    total: SURVIVAL_KIT_CATALOG.length,
    checkedCount,
    items
  });
});

export default router;
