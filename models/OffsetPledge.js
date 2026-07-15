// ===== CONVENE BACKEND: models/OffsetPledge.js =====
// An attendee's pledge to offset some number of tonnes of CO2 against an
// OffsetProject for an event. A user holds at most one pledge per event (the
// pledge is upserted on the user+event pair), so re-pledging just updates which
// project and how many tonnes they've committed. No money changes hands — the
// pledge is illustrative and exists to surface a community total and a personal
// commitment, not to bill anyone.
import mongoose from 'mongoose';

const OffsetPledgeSchema = new mongoose.Schema(
  {
    // The attendee who made the pledge.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the pledge is scoped to (one pledge per user per event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The offset project the user chose to back.
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'OffsetProject', required: true },
    // How many tonnes of CO2 the user pledged to offset (illustrative).
    tonnes: { type: Number, required: true, min: 0 }
  },
  { timestamps: true }
);

// One pledge per user per event — the route upserts on this pair.
OffsetPledgeSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('OffsetPledge', OffsetPledgeSchema);
