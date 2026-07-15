// ===== CONVENE BACKEND: routes/giveaways.js =====
// Sponsor swag & giveaways. Attendees browse the giveaways for an event (newest
// first) with the sponsoring company's name surfaced and their own claim status
// resolved. Claiming requires the matching code and is capped by `limit`; a
// successful claim notifies nobody but is idempotent (already-claimed is a no-op
// success). Sponsors / organizers can publish new giveaways.
import express from 'express';
import Giveaway from '../models/Giveaway.js';
import Sponsor from '../models/Sponsor.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Project a giveaway into the client shape (serializes with `id`), surfacing the
// sponsor's companyName and whether the requesting user has already claimed it.
function shape(doc, userId) {
  const sponsor = doc.sponsor && typeof doc.sponsor === 'object' ? doc.sponsor : null;
  const claimedBy = Array.isArray(doc.claimedBy) ? doc.claimedBy : [];
  const claimedCount = claimedBy.length;
  const claimed = claimedBy.some((u) => String(u) === String(userId));
  return {
    id: String(doc._id),
    sponsorName: sponsor ? sponsor.companyName : '',
    title: doc.title,
    description: doc.description || '',
    claimed,
    claimedCount,
    limit: doc.limit || 0,
    createdAt: doc.createdAt
  };
}

// List giveaways for an event, newest first.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const giveaways = await Giveaway.find(filter)
    .populate('sponsor', 'companyName')
    .sort({ createdAt: -1 });
  res.json(giveaways.map((g) => shape(g, req.user._id)));
});

// Publish a new giveaway (sponsor / organizer action).
router.post('/', async (req, res) => {
  const { sponsor, event, title, description = '', code = '', limit = 0 } = req.body || {};
  if (!sponsor) return res.status(400).json({ message: 'sponsor is required' });
  if (!event) return res.status(400).json({ message: 'event is required' });
  if (!title || !title.trim()) return res.status(400).json({ message: 'title is required' });

  // Authorization: only an organizer of the event may publish giveaways, so an
  // ordinary attendee can't forge offers attributed to a sponsor.
  const membership = await EventMembership.findOne({
    user: req.user._id,
    event,
    role: 'organizer'
  });
  if (!membership) {
    return res.status(403).json({ message: 'Only event organizers can publish giveaways' });
  }

  const sponsorDoc = await Sponsor.findById(sponsor);
  if (!sponsorDoc) return res.status(404).json({ message: 'sponsor not found' });

  let created = await Giveaway.create({
    sponsor,
    event,
    title: title.trim(),
    description,
    code: String(code || '').trim(),
    limit: Number(limit) || 0
  });
  created = await created.populate('sponsor', 'companyName');
  res.status(201).json(shape(created, req.user._id));
});

// Claim a giveaway with a code. Returns the updated shape on success.
// 403 wrong-code, 409 limit-reached. Already-claimed is an idempotent success.
router.post('/:id/claim', async (req, res) => {
  const { code = '' } = req.body || {};
  const giveaway = await Giveaway.findById(req.params.id).populate('sponsor', 'companyName');
  if (!giveaway) return res.status(404).json({ message: 'giveaway not found' });

  // Already claimed → idempotent success.
  if (giveaway.claimedBy.some((u) => String(u) === String(req.user._id))) {
    return res.json(shape(giveaway, req.user._id));
  }

  const expected = String(giveaway.code || '').trim();
  if (expected && String(code).trim() !== expected) {
    return res.status(403).json({ message: 'Incorrect code' });
  }

  if (giveaway.limit > 0 && giveaway.claimedBy.length >= giveaway.limit) {
    return res.status(409).json({ message: 'This giveaway has reached its limit' });
  }

  giveaway.claimedBy.push(req.user._id);
  await giveaway.save();
  res.json(shape(giveaway, req.user._id));
});

export default router;
