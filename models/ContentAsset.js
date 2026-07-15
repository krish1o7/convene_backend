// ===== CONVENE BACKEND: models/ContentAsset.js =====
// A recording, slide deck, or document that keeps a session useful after it
// ends. availableAfter lets on-demand content open once the live talk is over.
import mongoose from 'mongoose';

const ContentAssetSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
    title: { type: String, required: true },
    assetType: { type: String, enum: ['recording', 'slides', 'document', 'link'], default: 'recording' },
    url: { type: String, default: '' },
    availableAfter: Date
  },
  { timestamps: true }
);

export default mongoose.model('ContentAsset', ContentAssetSchema);
