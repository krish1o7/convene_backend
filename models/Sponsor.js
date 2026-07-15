// ===== CONVENE BACKEND: models/Sponsor.js =====
import mongoose from 'mongoose';

const SponsorSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    companyName: { type: String, required: true },
    tier: { type: String, enum: ['exhibitor', 'silver', 'gold', 'platinum'], default: 'exhibitor' },
    logoUrl: { type: String, default: '' },
    description: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Sponsor', SponsorSchema);
