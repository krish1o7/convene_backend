// ===== CONVENE BACKEND: models/DailyChallengeDone.js =====
// A record that a user completed the rotating daily challenge for a given day at
// a given event. There is exactly one rotating challenge per calendar day (chosen
// deterministically from a static catalog in the route by day-of-year), so a
// completion is uniquely identified by (user, event, day) where `day` is the
// civil date string YYYY-MM-DD. Marking a day done is idempotent: a compound
// unique index makes a second attempt a no-op rather than a duplicate. The route
// counts how many distinct users completed today's challenge for the "others who
// did it" badge.
import mongoose from 'mongoose';

const DailyChallengeDoneSchema = new mongoose.Schema(
  {
    // The attendee who completed the challenge.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this completion belongs to (the daily challenge is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The civil date the challenge was completed for, as YYYY-MM-DD. Stored as a
    // string (not a Date) so it represents a calendar day, not an instant.
    day: { type: String, required: true }
  },
  { timestamps: true }
);

// One completion per (user, event, day). Makes "mark done" idempotent and lets
// the route count distinct completers cheaply.
DailyChallengeDoneSchema.index({ user: 1, event: 1, day: 1 }, { unique: true });
// The primary read path: how many completed a given day's challenge for an event.
DailyChallengeDoneSchema.index({ event: 1, day: 1 });

export default mongoose.model('DailyChallengeDone', DailyChallengeDoneSchema);
