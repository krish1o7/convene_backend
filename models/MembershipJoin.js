// ===== CONVENE BACKEND: models/MembershipJoin.js =====
// A record that a user has "joined the society" at a given tier for an event.
// This is a pledge, not a payment — no charge is ever made. Each (user, event)
// pair has at most one join: joining a different tier replaces the previous one
// rather than stacking, so a person belongs to exactly one tier at a time. The
// unique compound index enforces that one-row-per-member invariant at the DB
// level, and the member count per tier is derived by aggregating these rows.
import mongoose from 'mongoose';

const MembershipJoinSchema = new mongoose.Schema(
  {
    // The member who joined.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event whose society they joined.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The name of the tier they pledged at (mirrors MembershipTier.name). Stored
    // by name so the join survives even if a tier document is later re-seeded.
    tierName: { type: String, required: true, trim: true, maxlength: 80 }
  },
  { timestamps: true }
);

// One membership per (user, event): joining a new tier replaces the old one.
MembershipJoinSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('MembershipJoin', MembershipJoinSchema);
