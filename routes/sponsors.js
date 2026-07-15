// ===== CONVENE BACKEND: routes/sponsors.js =====
// Sponsor/exhibitor tooling. The validated pain is BANT-less lead capture and
// Excel-bound reporting, so leads carry intent + authority and ROI is one call.
import express from 'express';
import Sponsor from '../models/Sponsor.js';
import Booth from '../models/Booth.js';
import Lead from '../models/Lead.js';
import SponsorTouchpoint from '../models/SponsorTouchpoint.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// List sponsors (optionally for an event).
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  const sponsors = await Sponsor.find(filter).sort({ tier: 1, companyName: 1 });
  res.json(sponsors);
});

// Sponsor detail + booths.
router.get('/:id', async (req, res) => {
  const sponsor = await Sponsor.findById(req.params.id);
  if (!sponsor) return res.status(404).json({ message: 'Sponsor not found' });
  const booths = await Booth.find({ sponsor: sponsor._id });
  res.json({ sponsor, booths });
});

// Log a booth visit (a touchpoint feeding the ROI ledger).
router.post('/:id/visit', async (req, res) => {
  const sponsor = await Sponsor.findById(req.params.id);
  if (!sponsor) return res.status(404).json({ message: 'Sponsor not found' });
  await SponsorTouchpoint.create({
    sponsor: sponsor._id,
    event: sponsor.event,
    attendee: req.user._id,
    touchType: 'booth_visit'
  });
  res.json({ ok: true });
});

// Consent-based lead exchange: the attendee chooses to share their card, with
// their own interest level and (optionally) buying authority. No cold scanning.
router.post('/:id/share', async (req, res) => {
  const sponsor = await Sponsor.findById(req.params.id);
  if (!sponsor) return res.status(404).json({ message: 'Sponsor not found' });
  const { interestLevel = 'warm', budgetAuthority = 'unknown', notes = '' } = req.body || {};
  const lead = await Lead.create({
    sponsor: sponsor._id,
    event: sponsor.event,
    attendee: req.user._id,
    fullName: req.user.name,
    email: req.user.email,
    interestLevel,
    budgetAuthority,
    notes
  });
  await SponsorTouchpoint.create({
    sponsor: sponsor._id,
    event: sponsor.event,
    attendee: req.user._id,
    touchType: 'lead_capture',
    relatedId: String(lead._id)
  });
  res.json({ ok: true, leadId: String(lead._id) });
});

// Sponsor-staff view of captured leads.
router.get('/:id/leads', async (req, res) => {
  const leads = await Lead.find({ sponsor: req.params.id }).sort({ createdAt: -1 });
  res.json(leads);
});

// Self-serve ROI report — no Excel, no enterprise paywall.
router.get('/:id/roi', async (req, res) => {
  const sponsorId = req.params.id;
  const leads = await Lead.find({ sponsor: sponsorId });
  const touchpoints = await SponsorTouchpoint.find({ sponsor: sponsorId });

  const byInterest = { hot: 0, warm: 0, cold: 0 };
  const byAuthority = { decision_maker: 0, influencer: 0, none: 0, unknown: 0 };
  for (const l of leads) {
    byInterest[l.interestLevel] = (byInterest[l.interestLevel] || 0) + 1;
    byAuthority[l.budgetAuthority] = (byAuthority[l.budgetAuthority] || 0) + 1;
  }

  res.json({
    totalLeads: leads.length,
    byInterest,
    byAuthority,
    decisionMakerLeads: byAuthority.decision_maker,
    touchpoints: touchpoints.length,
    boothVisits: touchpoints.filter((t) => t.touchType === 'booth_visit').length
  });
});

export default router;
