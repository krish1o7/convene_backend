// ===== CONVENE BACKEND: routes/passport.js =====
// Exhibitor Passport ("booth bingo") — attendees collect a stamp by visiting each
// sponsor booth at an event, and the passport reads as "complete" once every booth
// is stamped. The list returns all of the event's sponsors annotated for the
// signed-in user with whether they've collected each one, plus a collected count,
// the total number of booths, and a `complete` flag for the celebratory banner.
// Collecting is an idempotent upsert keyed on (user, sponsor), so visiting a booth
// twice never double-stamps. Stamping verifies the sponsor belongs to the event
// and that the requester is a member of that event (no cross-event stamping).
import express from 'express';
import mongoose from 'mongoose';
import Sponsor from '../models/Sponsor.js';
import PassportStamp from '../models/PassportStamp.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a booth for the client, keyed by `id`, annotated with whether the
// signed-in user has collected its stamp.
const boothView = (s, collected) => ({
  id: String(s._id),
  companyName: s.companyName,
  tier: s.tier,
  logoUrl: s.logoUrl || '',
  description: s.description || '',
  collected
});

// GET /?event=  — every booth for an event annotated with collected:true/false
// for the signed-in user, plus collectedCount, total, and a `complete` flag.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const sponsors = await Sponsor.find({ event }).sort({ companyName: 1 });
  const stamps = await PassportStamp.find({ user: req.user._id, event });
  const collectedIds = new Set(stamps.map((st) => String(st.sponsor)));

  const booths = sponsors.map((s) => boothView(s, collectedIds.has(String(s._id))));
  const total = booths.length;
  const collectedCount = booths.filter((b) => b.collected).length;

  res.json({
    booths,
    collectedCount,
    total,
    complete: total > 0 && collectedCount === total
  });
});

// POST /:sponsorId/stamp  — collect a booth's stamp. Idempotent: the stamp is an
// upsert on (user, sponsor), so visiting a booth twice never duplicates. The
// sponsor must belong to the event and the requester must be a member of it.
router.post('/:sponsorId/stamp', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.sponsorId)) {
    return res.status(400).json({ message: 'Invalid sponsor' });
  }
  const { event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // The sponsor must exist and belong to the event being stamped (prevents
  // stamping a booth from another event).
  const sponsor = await Sponsor.findOne({ _id: req.params.sponsorId, event });
  if (!sponsor) {
    return res.status(404).json({ message: 'Booth not found for this event' });
  }

  // Authorization: only members of the event may stamp its booths.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to collect booth stamps' });
  }

  // Collect atomically and idempotently: upsert on (user, sponsor) so concurrent
  // or repeated taps converge on a single stamp rather than racing to insert
  // duplicates. The unique index backs this guarantee.
  await PassportStamp.findOneAndUpdate(
    { user: req.user._id, sponsor: sponsor._id },
    { $setOnInsert: { event, ts: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Return the refreshed passport so the client can re-render progress + banner.
  const sponsors = await Sponsor.find({ event }).sort({ companyName: 1 });
  const stamps = await PassportStamp.find({ user: req.user._id, event });
  const collectedIds = new Set(stamps.map((st) => String(st.sponsor)));

  const booths = sponsors.map((s) => boothView(s, collectedIds.has(String(s._id))));
  const total = booths.length;
  const collectedCount = booths.filter((b) => b.collected).length;

  res.json({
    booths,
    collectedCount,
    total,
    complete: total > 0 && collectedCount === total
  });
});

export default router;
