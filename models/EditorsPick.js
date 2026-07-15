// ===== CONVENE BACKEND: models/EditorsPick.js =====
// An organizer-curated "don't miss today" recommendation for an event. Picks are
// hand-picked by the organizing team to surface the best of a given day — a key
// session, a sponsor worth visiting, a social to attend, or a practical tip.
// Each pick names what it points at (`refLabel`) and is optionally scoped to a
// single day (`day` as YYYY-MM-DD, or 'any' for picks that hold all event long).
// Attendees can save a pick for later; `savedBy` is a toggleable set of users, so
// each person counts exactly once and "did I save?" is a cheap membership test.
import mongoose from 'mongoose';

const EditorsPickSchema = new mongoose.Schema(
  {
    // The event this pick belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The headline of the recommendation.
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // A short editorial blurb on why it's worth your time.
    blurb: { type: String, default: '', trim: true, maxlength: 600 },
    // What the pick points at — e.g. a session, sponsor, or social activity.
    kind: {
      type: String,
      enum: ['session', 'sponsor', 'social', 'tip'],
      default: 'session'
    },
    // A free-form label for the referenced thing (e.g. "Keynote Hall A, 9am").
    refLabel: { type: String, default: '', trim: true, maxlength: 200 },
    // The day this pick is featured (YYYY-MM-DD), or 'any' for the whole event.
    day: { type: String, default: 'any', trim: true },
    // The set of users who saved this pick, toggled on save and counted for the badge.
    savedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's picks, newest first (today-first ordering is
// applied in the route after projection).
EditorsPickSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('EditorsPick', EditorsPickSchema);
