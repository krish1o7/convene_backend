// ===== CONVENE BACKEND: models/Offer.js =====
// A sponsor-published deal for an event: a titled promotion with an optional
// redeem code and expiry. Offers belong to a Sponsor (which carries the
// companyName) and are scoped to an Event so attendees only see live deals for
// the conference they're attending.
import mongoose from 'mongoose';

const OfferSchema = new mongoose.Schema(
  {
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    code: { type: String, default: '' },
    expiresAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.model('Offer', OfferSchema);
