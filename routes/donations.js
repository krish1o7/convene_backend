// ===== CONVENE BACKEND: routes/donations.js =====
// Donations — pledge toward an event's fundraising campaigns (e.g. a student
// travel fund) and watch progress climb toward each goal. Pledges are DEMO ONLY:
// nothing is charged. Listing returns each campaign annotated for the signed-in
// user with the total raised (sum of pledges), the pledge count, the percent of
// goal reached, and the user's own pledge if any. Pledging records or replaces
// the user's single pledge for a campaign; only attendees of the campaign's event
// may pledge or read campaign progress (it aggregates member-generated pledges).
import express from 'express';
import mongoose from 'mongoose';
import DonationCampaign from '../models/DonationCampaign.js';
import DonationPledge from '../models/DonationPledge.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a campaign for the client, annotated with aggregate progress and the
// signed-in user's own pledge (if any). `raisedCents`/`pledgeCount` come from the
// pre-summed maps; `myPledge` is the caller's pledge document or null.
const campaignView = (c, raisedCents, pledgeCount, myPledge) => {
  const goal = c.goalCents || 0;
  const raised = raisedCents || 0;
  const percent = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  return {
    id: String(c._id),
    title: c.title,
    description: c.description || '',
    goalCents: goal,
    raisedCents: raised,
    pledgeCount: pledgeCount || 0,
    percent,
    tiers: (c.tiers || []).map((t) => ({ label: t.label, amountCents: t.amountCents })),
    myPledge: myPledge
      ? {
          amountCents: myPledge.amountCents,
          anonymous: !!myPledge.anonymous
        }
      : null,
    createdAt: c.createdAt
  };
};

// GET /?event=  — an event's donation campaigns, newest first, each with its
// raised total, pledge count, percent of goal, and the caller's own pledge.
// Reads aggregate member-generated pledges, so EventMembership is required.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may view campaign progress
  // (which aggregates other attendees' pledges).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view donation campaigns' });
  }

  const campaigns = await DonationCampaign.find({ event }).sort({ createdAt: -1 });

  // Sum pledges per campaign in one aggregation, then index by campaign id.
  const totals = await DonationPledge.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(event)) } },
    {
      $group: {
        _id: '$campaign',
        raisedCents: { $sum: '$amountCents' },
        pledgeCount: { $sum: 1 }
      }
    }
  ]);
  const totalsById = new Map(totals.map((t) => [String(t._id), t]));

  // The caller's own pledges for this event, indexed by campaign.
  const mine = await DonationPledge.find({ event, user: me });
  const mineById = new Map(mine.map((p) => [String(p.campaign), p]));

  res.json(
    campaigns.map((c) => {
      const t = totalsById.get(String(c._id));
      return campaignView(
        c,
        t ? t.raisedCents : 0,
        t ? t.pledgeCount : 0,
        mineById.get(String(c._id)) || null
      );
    })
  );
});

// POST /:id/pledge  {amountCents, anonymous}  — record or replace the signed-in
// user's pledge for a campaign. DEMO ONLY (nothing is charged). Only attendees of
// the campaign's event may pledge. The upsert keeps at most one pledge per user
// per campaign, so re-pledging adjusts the amount rather than double-counting.
router.post('/:id/pledge', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid campaign' });
  }
  const { amountCents, anonymous } = req.body || {};
  const n = Number(amountCents);
  if (!Number.isFinite(n) || n < 1) {
    return res.status(400).json({ message: 'Valid pledge amount required' });
  }
  const amount = Math.floor(n);

  const campaign = await DonationCampaign.findById(req.params.id);
  if (!campaign) return res.status(404).json({ message: 'Campaign not found' });

  // Authorization: only attendees of the campaign's event may pledge.
  const member = await EventMembership.findOne({ user: me, event: campaign.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to pledge' });
  }

  // Record or replace the user's single pledge for this campaign atomically: the
  // unique (campaign, user) index means this upsert can never create a second
  // pledge for the same person, so the raised total stays correct.
  await DonationPledge.findOneAndUpdate(
    { campaign: campaign._id, user: me },
    {
      $set: { amountCents: amount, anonymous: !!anonymous },
      $setOnInsert: { event: campaign.event }
    },
    { new: true, upsert: true }
  );

  // Re-summarize this campaign so the client gets fresh aggregate progress.
  const totals = await DonationPledge.aggregate([
    { $match: { campaign: campaign._id } },
    {
      $group: {
        _id: '$campaign',
        raisedCents: { $sum: '$amountCents' },
        pledgeCount: { $sum: 1 }
      }
    }
  ]);
  const t = totals[0];
  const myPledge = await DonationPledge.findOne({ campaign: campaign._id, user: me });

  res.json(
    campaignView(
      campaign,
      t ? t.raisedCents : 0,
      t ? t.pledgeCount : 0,
      myPledge
    )
  );
});

export default router;
