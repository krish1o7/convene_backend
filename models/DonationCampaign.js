// ===== CONVENE BACKEND: models/DonationCampaign.js =====
// A fundraising campaign attached to an event — e.g. a student travel fund or a
// diversity scholarship. A campaign has a monetary goal (stored in cents to avoid
// floating-point money) and a small set of suggested pledge tiers the UI offers
// as quick-pick buttons. Pledges are DEMO ONLY: nothing is charged. The amount
// raised, pledge count, and progress toward the goal are computed in the route by
// summing the campaign's DonationPledge documents.
import mongoose from 'mongoose';

// A suggested pledge tier shown as a quick-pick button (no _id needed per tier).
const DonationTierSchema = new mongoose.Schema(
  {
    // Short label for the tier, e.g. "Supporter" or "Champion".
    label: { type: String, required: true, trim: true, maxlength: 80 },
    // The tier's pledge amount, in cents.
    amountCents: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const DonationCampaignSchema = new mongoose.Schema(
  {
    // The event this campaign belongs to (campaigns are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The campaign's headline, e.g. "Student Travel Fund".
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // What the money is for — shown on the campaign card.
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    // The fundraising target, in cents. Progress is measured against this.
    goalCents: { type: Number, required: true, min: 1 },
    // Suggested pledge amounts offered as quick-pick buttons in the UI.
    tiers: { type: [DonationTierSchema], default: [] }
  },
  { timestamps: true }
);

// The primary read path: an event's campaigns, newest first.
DonationCampaignSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('DonationCampaign', DonationCampaignSchema);
