// ===== CONVENE BACKEND: models/NewsletterSub.js =====
// A single attendee's newsletter subscription for one event. The catalog of
// topics is static in the route; this model only records WHICH of those topic
// keys a user has opted into. It is owner-private: exactly one document per
// (user, event) pair, holding the set of subscribed topic keys. Saving simply
// replaces the user's `topics` array, so the route can upsert idempotently.
import mongoose from 'mongoose';

const NewsletterSubSchema = new mongoose.Schema(
  {
    // The attendee who owns this subscription (owner-scoped, private).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this subscription applies to (subscriptions are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The set of subscribed topic keys, validated against the static catalog in
    // the route before being persisted.
    topics: [{ type: String }]
  },
  { timestamps: true }
);

// One subscription document per attendee per event — the route upserts on this.
NewsletterSubSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('NewsletterSub', NewsletterSubSchema);
