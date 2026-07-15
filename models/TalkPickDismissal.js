// ===== CONVENE BACKEND: models/TalkPickDismissal.js =====
// Talk Picks are computed on the fly from a user's saved sessions (the
// "because you saved X" recommender) — they aren't persisted. The only durable
// state is a user's choice to dismiss a recommended session so it stops being
// suggested. Each row is owner-scoped: one (user, event, session) the attendee
// has hidden from their picks. Reads and writes are filtered by `user`, so a
// dismissal is private to the person who made it.
import mongoose from 'mongoose';

const TalkPickDismissalSchema = new mongoose.Schema(
  {
    // The attendee who dismissed the pick (owner-scoped, private).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the dismissal applies to (picks are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The recommended session the attendee chose to hide from their picks.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true }
  },
  { timestamps: true }
);

// One dismissal per (user, session); dismissing again is idempotent.
TalkPickDismissalSchema.index({ user: 1, session: 1 }, { unique: true });

export default mongoose.model('TalkPickDismissal', TalkPickDismissalSchema);
