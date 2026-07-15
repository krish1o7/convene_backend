// ===== CONVENE BACKEND: models/BuddyOptIn.js =====
// Buddy System — an attendee opts in to be paired with a conference buddy for a
// single event. Each opt-in records the user's interests (used as icebreaker
// fodder) and, once matched, who they were paired with. Pairing is symmetric:
// when two opt-ins are matched, each one's `pairedWith` points at the other's
// user. An opt-in with a null `pairedWith` is still waiting in the queue. The
// pairing itself is performed atomically in the route so two simultaneous
// opt-ins can't both claim the same waiting partner.
import mongoose from 'mongoose';

const BuddyOptInSchema = new mongoose.Schema(
  {
    // The attendee who opted in.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this opt-in is scoped to (buddies are per-event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Free-form interests the attendee shares, surfaced as icebreaker hints.
    interests: [{ type: String, trim: true, maxlength: 60 }],
    // The user this opt-in is paired with, or null while still waiting.
    pairedWith: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

// One opt-in per (user, event) — re-opting-in updates in place.
BuddyOptInSchema.index({ user: 1, event: 1 }, { unique: true });

// The matching queue read path: unpaired opt-ins for an event, earliest first.
BuddyOptInSchema.index({ event: 1, pairedWith: 1, createdAt: 1 });

export default mongoose.model('BuddyOptIn', BuddyOptInSchema);
