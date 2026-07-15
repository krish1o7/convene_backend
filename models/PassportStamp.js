// ===== CONVENE BACKEND: models/PassportStamp.js =====
// A single booth-visit stamp in an attendee's exhibitor passport ("booth bingo").
// A stamp records that a given user collected a given sponsor's booth at an event.
// The (user, sponsor) pair is unique, so collecting is idempotent — visiting the
// same booth twice never produces a duplicate stamp, and "have I collected this
// booth?" is a cheap existence test. The event is recorded too so the passport
// can be scoped per event without re-deriving it from the sponsor.
import mongoose from 'mongoose';

const PassportStampSchema = new mongoose.Schema(
  {
    // The attendee who collected the stamp.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this passport belongs to (the passport is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The sponsor booth that was visited.
    sponsor: { type: mongoose.Schema.Types.ObjectId, ref: 'Sponsor', required: true },
    // When the booth was stamped.
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One stamp per user per sponsor — guarantees idempotent collection and lets the
// upsert in the route dedupe at the database level.
PassportStampSchema.index({ user: 1, sponsor: 1 }, { unique: true });
// The primary read path: an attendee's stamps for an event.
PassportStampSchema.index({ user: 1, event: 1 });

export default mongoose.model('PassportStamp', PassportStampSchema);
