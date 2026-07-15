// ===== CONVENE BACKEND: routes/offers.js =====
// Sponsor offers & deals. Attendees browse the active offers for an event
// (expired ones filtered out, newest first) with the sponsoring company's name
// surfaced for display. Sponsors and organizers can publish new offers.
import express from 'express';
import Offer from '../models/Offer.js';
import Sponsor from '../models/Sponsor.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Project an offer into the client shape, surfacing the sponsor's companyName.
function shape(doc) {
  const sponsor = doc.sponsor && typeof doc.sponsor === 'object' ? doc.sponsor : null;
  return {
    _id: doc._id,
    sponsor: sponsor ? sponsor._id : doc.sponsor,
    event: doc.event,
    companyName: sponsor ? sponsor.companyName : '',
    title: doc.title,
    description: doc.description,
    code: doc.code,
    expiresAt: doc.expiresAt,
    createdAt: doc.createdAt
  };
}

// List active offers for an event: not-yet-expired (or no expiry), newest first.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  filter.$or = [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }];
  const offers = await Offer.find(filter)
    .populate('sponsor', 'companyName')
    .sort({ createdAt: -1 });
  res.json(offers.map(shape));
});

// Publish a new offer (sponsor / organizer action).
router.post('/', async (req, res) => {
  const { sponsor, event, title, description = '', code = '', expiresAt } = req.body || {};
  if (!sponsor) return res.status(400).json({ message: 'sponsor is required' });
  if (!title || !title.trim()) return res.status(400).json({ message: 'title is required' });

  const sponsorDoc = await Sponsor.findById(sponsor);
  if (!sponsorDoc) return res.status(404).json({ message: 'sponsor not found' });

  let created = await Offer.create({
    sponsor,
    event,
    title: title.trim(),
    description,
    code: code.trim(),
    expiresAt: expiresAt ? new Date(expiresAt) : undefined
  });
  created = await created.populate('sponsor', 'companyName');
  res.status(201).json(shape(created));
});

export default router;
