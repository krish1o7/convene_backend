// ===== CONVENE BACKEND: models/DonationPledge.js =====
// A single attendee's pledge toward a DonationCampaign. Pledges are DEMO ONLY —
// no real payment is taken; this records intent so the campaign card can show
// progress toward its goal. Each user has at most one pledge per campaign (a
// re-pledge replaces the previous amount), enforced by a unique compound index,
// so summing pledges never double-counts a person. `anonymous` hides the pledger
// from any public attribution while the user link is still recorded server-side.
import mongoose from 'mongoose';

const DonationPledgeSchema = new mongoose.Schema(
  {
    // The attendee who made the pledge. Recorded even for anonymous pledges so
    // the server can resolve "my pledge" and prevent duplicates per campaign.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the campaign belongs to (denormalized for membership checks/scoping).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The campaign this pledge counts toward.
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'DonationCampaign', required: true, index: true },
    // The pledged amount, in cents. Replaced on re-pledge.
    amountCents: { type: Number, required: true, min: 1 },
    // When true, the pledger is not attributed publicly (no name shown).
    anonymous: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// At most one pledge per user per campaign — a re-pledge updates this document
// rather than adding a second, so the raised total counts each person once.
DonationPledgeSchema.index({ campaign: 1, user: 1 }, { unique: true });

export default mongoose.model('DonationPledge', DonationPledgeSchema);
