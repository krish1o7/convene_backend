// ===== CONVENE BACKEND: models/Points.js =====
// An append-only ledger of points awarded to a user. We never mutate a balance
// field; a user's total is the sum of their award rows. This keeps the
// leaderboard auditable (every point traces back to a reason) and makes
// double-award guards trivial — just look for an existing row with the reason.
import mongoose from 'mongoose';

const PointsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    points: { type: Number, required: true, default: 0 },
    reason: { type: String, required: true }
  },
  { timestamps: true }
);

// Common query: "all my awards for this event, newest first."
PointsSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('Points', PointsSchema);
