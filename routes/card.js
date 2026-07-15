// ===== CONVENE BACKEND: routes/card.js =====
// Digital Business Card — an attendee's shareable contact identity for an event.
// Each card is owner-scoped (one per user + event) and is created lazily from
// the signed-in user's profile the first time they open it, so there is always
// something to show. The owner can edit their card; sharing it logs a CardShare
// so both sides can later see who they exchanged cards with. The "shares"
// endpoint returns two directions: cards I handed out, and cards I received.
import express from 'express';
import mongoose from 'mongoose';
import BusinessCard from '../models/BusinessCard.js';
import CardShare from '../models/CardShare.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Sanitize the labeled-links array coming from the client.
const cleanLinks = (links) =>
  Array.isArray(links)
    ? links
        .map((l) => ({
          label: typeof l?.label === 'string' ? l.label.trim() : '',
          url: typeof l?.url === 'string' ? l.url.trim() : ''
        }))
        .filter((l) => l.label && l.url)
        .slice(0, 12)
    : [];

// Shape a card for the client, keyed by `id`.
const cardView = (c) => ({
  id: String(c._id),
  displayName: c.displayName || '',
  title: c.title || '',
  org: c.org || '',
  email: c.email || '',
  links: (c.links || []).map((l) => ({ label: l.label, url: l.url })),
  tagline: c.tagline || '',
  theme: c.theme || 'indigo',
  createdAt: c.createdAt
});

// Shape a share-log entry, annotated with the other party's display name and
// a direction so the client can split "sent" vs "received".
const shareView = (s, direction) => ({
  id: String(s._id),
  direction,
  personName: s.personName || 'Member',
  ts: s.ts || s.createdAt
});

// Find the signed-in user's card for an event, creating a default from their
// profile if they don't have one yet.
const ensureCard = async (user, event) => {
  let card = await BusinessCard.findOne({ user: user._id, event });
  if (!card) {
    card = await BusinessCard.create({
      user: user._id,
      event,
      displayName: user.name || '',
      title: user.headline || '',
      org: user.affiliation || '',
      email: user.email || '',
      links: [],
      tagline: '',
      theme: 'indigo'
    });
  }
  return card;
};

// GET /?event=  — the signed-in user's own card for an event, created from
// their profile if it doesn't exist yet.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const card = await ensureCard(req.user, event);
  res.json(cardView(card));
});

// PUT /  {event, displayName, title, org, email, links, tagline, theme}  — edit
// the signed-in user's card for an event. Owner only (the card is keyed by user).
router.put('/', async (req, res) => {
  const { event, displayName, title, org, email, links, tagline, theme } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const card = await ensureCard(req.user, event);

  if (displayName !== undefined) card.displayName = String(displayName).trim();
  if (title !== undefined) card.title = String(title).trim();
  if (org !== undefined) card.org = String(org).trim();
  if (email !== undefined) card.email = String(email).trim();
  if (tagline !== undefined) card.tagline = String(tagline).trim();
  if (theme !== undefined) card.theme = String(theme).trim() || 'indigo';
  if (links !== undefined) card.links = cleanLinks(links);

  await card.save();
  res.json(cardView(card));
});

// GET /shares  — the signed-in user's exchange history for the active context:
// cards they handed out (sent) and cards they received, newest first, each
// annotated with the other party's name.
router.get('/shares', async (req, res) => {
  const me = String(req.user._id);

  // Cards I sent: shares whose fromCard belongs to me.
  const myCards = await BusinessCard.find({ user: req.user._id }).select('_id');
  const myCardIds = myCards.map((c) => c._id);

  const sent = await CardShare.find({ fromCard: { $in: myCardIds } })
    .sort({ ts: -1 })
    .populate('toUser', 'name');

  const received = await CardShare.find({ toUser: req.user._id })
    .sort({ ts: -1 })
    .populate({ path: 'fromCard', populate: { path: 'user', select: 'name' } });

  const sentViews = sent.map((s) =>
    shareView({ ...s.toObject(), personName: s.toUser && s.toUser.name }, 'sent')
  );
  const receivedViews = received
    .filter((s) => s.fromCard) // skip if the source card was removed
    .map((s) =>
      shareView(
        {
          ...s.toObject(),
          personName: s.fromCard && s.fromCard.user && s.fromCard.user.name
        },
        'received'
      )
    )
    .filter((s) => String(s.id) && s.personName !== me); // keep distinct entries

  res.json([...sentViews, ...receivedViews].sort((a, b) => new Date(b.ts) - new Date(a.ts)));
});

// POST /share  {toUser, event}  — log that the signed-in user shared their card
// for an event with another attendee. Creates the sender's card if needed.
router.post('/share', async (req, res) => {
  const { toUser, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!toUser || !mongoose.isValidObjectId(toUser)) {
    return res.status(400).json({ message: 'Valid recipient required' });
  }
  if (String(toUser) === String(req.user._id)) {
    return res.status(400).json({ message: 'Cannot share with yourself' });
  }

  const card = await ensureCard(req.user, event);
  const share = await CardShare.create({
    fromCard: card._id,
    toUser,
    event,
    ts: new Date()
  });

  res.json(shareView({ ...share.toObject(), personName: 'Member' }, 'sent'));
});

export default router;
