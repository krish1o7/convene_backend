// ===== CONVENE BACKEND: models/HuntCompletion.js =====
// One row per (user, task) a user has redeemed. The unique compound index is
// the double-redeem guard: a second /complete with the same code throws a
// duplicate-key error we translate into a friendly "already done" message.
import mongoose from 'mongoose';

const HuntCompletionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'HuntTask', required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true }
  },
  { timestamps: true }
);

HuntCompletionSchema.index({ user: 1, task: 1 }, { unique: true });

export default mongoose.model('HuntCompletion', HuntCompletionSchema);
