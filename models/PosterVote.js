// ===== CONVENE BACKEND: models/PosterVote.js =====
// People's-choice voting for best poster/demo — distinct from the structured
// talks Award Voting. Each attendee gets exactly one vote per event for their
// favourite poster, and they're allowed to switch it freely (a vote is a single
// row, replaced in place on change). We don't store a separate count on the
// Poster itself; tallies are derived by counting the votes for an event so the
// "live" bar stays honest without write contention on the poster documents.
import mongoose from 'mongoose';

const PosterVoteSchema = new mongoose.Schema(
  {
    // The event this vote is scoped to (one vote per user per event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The voter. Combined with `event` this is the natural key — see the unique
    // compound index below — so switching a vote updates the same row.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The poster the user is currently backing for people's choice.
    poster: { type: mongoose.Schema.Types.ObjectId, ref: 'Poster', required: true, index: true }
  },
  { timestamps: true }
);

// One vote per user per event. Enforced at the database level so a switch is a
// single atomic upsert against this key (no read-then-write race that could let
// a user accumulate two votes in the same event).
PosterVoteSchema.index({ event: 1, user: 1 }, { unique: true });

// The primary tally read path: all votes for an event, grouped by poster.
PosterVoteSchema.index({ event: 1, poster: 1 });

export default mongoose.model('PosterVote', PosterVoteSchema);
