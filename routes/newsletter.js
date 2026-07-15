// ===== CONVENE BACKEND: routes/newsletter.js =====
// Newsletter — attendees subscribe to topic-based update digests during an
// event (program changes, social events, sponsor offers, accessibility notices,
// awards). The catalog of topics is a static list owned by this route; the only
// per-user state is which topic keys an attendee has opted into, stored in a
// NewsletterSub document that is owner-private (one per user per event).
// GET /?event=  returns the static catalog annotated with the signed-in user's
// subscribed state. POST /  {event, topics}  replaces the user's subscription —
// owner-scoped, validated against the catalog so only known topics persist.
import express from 'express';
import mongoose from 'mongoose';
import NewsletterSub from '../models/NewsletterSub.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The static topic catalog. Keys are stable identifiers persisted on a
// subscription; the rest is presentation shipped to the client for rendering.
const NEWSLETTER_TOPICS = [
  {
    key: 'program',
    name: 'Program changes',
    description: 'Schedule updates, room moves, and last-minute talk swaps.',
    symbol: 'calendar.badge.clock'
  },
  {
    key: 'social',
    name: 'Social events',
    description: 'Mixers, dinners, and after-hours meetups as they fill up.',
    symbol: 'party.popper.fill'
  },
  {
    key: 'sponsor',
    name: 'Sponsor offers',
    description: 'Booth giveaways, demos, and partner discounts.',
    symbol: 'tag.fill'
  },
  {
    key: 'accessibility',
    name: 'Accessibility',
    description: 'Captioning, quiet rooms, and accommodation notices.',
    symbol: 'figure.roll'
  },
  {
    key: 'awards',
    name: 'Awards',
    description: 'Best-paper announcements and ceremony reminders.',
    symbol: 'rosette'
  }
];

const VALID_KEYS = new Set(NEWSLETTER_TOPICS.map((t) => t.key));

// Shape the catalog for the client, annotating each topic with whether the
// signed-in user is subscribed to it.
const topicView = (t, subscribed) => ({
  id: t.key,
  key: t.key,
  name: t.name,
  description: t.description,
  symbol: t.symbol,
  subscribed: subscribed.has(t.key)
});

// GET /?event=  — the static topic catalog, annotated with the signed-in user's
// subscribed state. Reading a member-generated subscription requires that the
// user has joined the event.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read their subscription.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to manage newsletters' });
  }

  const sub = await NewsletterSub.findOne({ user: me, event });
  const subscribed = new Set((sub && sub.topics) || []);
  res.json(NEWSLETTER_TOPICS.map((t) => topicView(t, subscribed)));
});

// POST /  {event, topics}  — replace the signed-in user's subscription for an
// event with the given set of topic keys. Owner-scoped: only the user's own
// subscription is ever touched. Unknown keys are dropped so only catalog topics
// persist. The upsert is atomic via findOneAndUpdate so concurrent saves can't
// create duplicate documents for the same (user, event).
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, topics } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may subscribe.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to manage newsletters' });
  }

  // Sanitize: keep only known topic keys, de-duplicated, in catalog order.
  const requested = new Set(Array.isArray(topics) ? topics : []);
  const safeTopics = NEWSLETTER_TOPICS
    .map((t) => t.key)
    .filter((k) => requested.has(k) && VALID_KEYS.has(k));

  const sub = await NewsletterSub.findOneAndUpdate(
    { user: me, event },
    { $set: { topics: safeTopics } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const subscribed = new Set(sub.topics || []);
  res.json(NEWSLETTER_TOPICS.map((t) => topicView(t, subscribed)));
});

export default router;
