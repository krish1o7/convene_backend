// ===== CONVENE BACKEND: models/Block.js =====
// A one-directional "I don't want to hear from this person" record. The unique
// {user, blocked} index makes blocking idempotent — re-blocking someone is a
// no-op rather than a duplicate row — and lets other features (messaging,
// connections) cheaply ask "has A blocked B?". Blocks are account-wide, not
// per-event, because the safety need follows the person, not the conference.
import mongoose from 'mongoose';

const BlockSchema = new mongoose.Schema(
  {
    // The person doing the blocking (the owner of this record).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // The person being blocked.
    blocked: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }
  },
  { timestamps: true }
);

// One block per (user, blocked) pair — blocking twice is harmless and silent.
BlockSchema.index({ user: 1, blocked: 1 }, { unique: true });

export default mongoose.model('Block', BlockSchema);
