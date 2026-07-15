// ===== CONVENE BACKEND: models/SavedSession.js =====
// One row per (user, session) the attendee added to their personal agenda.
import mongoose from 'mongoose';

const SavedSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true }
  },
  { timestamps: true }
);

SavedSessionSchema.index({ user: 1, session: 1 }, { unique: true });

export default mongoose.model('SavedSession', SavedSessionSchema);
