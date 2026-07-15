// ===== CONVENE BACKEND: models/SponsorTouchpoint.js =====
// A log of every attendee-sponsor interaction. This is the ledger that lets us
// build a transparent, consented ROI report.
import mongoose from 'mongoose';

const SponsorTouchpointSchema = new mongoose.Schema(
  {
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    attendee: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    touchType: {
      type: String,
      enum: ['booth_visit', 'content_view', 'lead_capture', 'meeting', 'message'],
      default: 'booth_visit'
    },
    relatedId: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('SponsorTouchpoint', SponsorTouchpointSchema);
