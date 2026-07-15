// ===== CONVENE BACKEND: models/Giveaway.js =====
// A sponsor-run swag giveaway for an event: a titled prize protected by a claim
// `code`. Attendees who present the right code (while supply lasts, capped by
// `limit`) get added to `claimedBy`. Belongs to a Sponsor (which carries the
// companyName) and is scoped to an Event so attendees only see live giveaways
// for the conference they're attending.
import mongoose from 'mongoose';

const GiveawaySchema = new mongoose.Schema(
  {
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    code: { type: String, default: '' },
    claimedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    limit: { type: Number, default: 0 } // 0 = unlimited
  },
  { timestamps: true }
);

export default mongoose.model('Giveaway', GiveawaySchema);
