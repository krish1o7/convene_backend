// ===== CONVENE BACKEND: models/Booth.js =====
import mongoose from 'mongoose';

const BoothSchema = new mongoose.Schema(
  {
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    name: { type: String, required: true },
    type: { type: String, enum: ['physical', 'virtual', 'both'], default: 'physical' },
    locationText: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Booth', BoothSchema);
