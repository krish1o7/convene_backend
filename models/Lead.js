// ===== CONVENE BACKEND: models/Lead.js =====
// The heart of the sponsor ROI story. Carries the context current apps miss:
// interest level and budget authority (BANT), not just a scanned name.
import mongoose from 'mongoose';

const LeadSchema = new mongoose.Schema(
  {
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true, index: true },
    booth: { type: mongoose.Schema.Types.ObjectId, ref: 'Booth' },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    attendee: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // present when consented
    fullName: { type: String, default: '' },
    email: { type: String, default: '' },
    interestLevel: { type: String, enum: ['hot', 'warm', 'cold'], default: 'warm' },
    budgetAuthority: {
      type: String,
      enum: ['decision_maker', 'influencer', 'none', 'unknown'],
      default: 'unknown'
    },
    notes: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Lead', LeadSchema);
