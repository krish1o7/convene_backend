// ===== CONVENE BACKEND: models/Connection.js =====
// A connection request between two users. Carries a status because the verified
// failure is non-reciprocity (two-thirds of requests go unanswered), and we
// want to measure and act on that.
import mongoose from 'mongoose';

const ConnectionSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'expired'],
      default: 'pending'
    },
    respondedAt: Date
  },
  { timestamps: true }
);

ConnectionSchema.index({ requester: 1, recipient: 1 }, { unique: true });

export default mongoose.model('Connection', ConnectionSchema);
