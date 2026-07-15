// ===== CONVENE BACKEND: models/Feedback.js =====
// A rating + comment a user leaves on a session. One per (user, session).
import mongoose from 'mongoose';

const FeedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, default: '' }
  },
  { timestamps: true }
);

FeedbackSchema.index({ user: 1, session: 1 }, { unique: true });

export default mongoose.model('Feedback', FeedbackSchema);
