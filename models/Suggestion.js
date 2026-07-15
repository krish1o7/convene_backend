// ===== CONVENE BACKEND: models/Suggestion.js =====
// A suggestion on an event's open ideas board — distinct from structured
// surveys. Any attendee can post a free-form idea, tag it with a category, and
// optionally post it anonymously (the author is still recorded server-side for
// abuse handling, but never attributed to the client). Other attendees upvote
// to signal support; `upvotes` is a toggleable set of users, so each person
// counts exactly once and "did I vote?" is a cheap membership test. Organizers
// move a suggestion through a lightweight lifecycle (open → planned/done/declined)
// so attendees can see what's being acted on.
import mongoose from 'mongoose';

const SuggestionSchema = new mongoose.Schema(
  {
    // The event this suggestion belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who posted it. Recorded even for anonymous posts so the
    // server can still tell the author apart (for `isMine`) and handle abuse.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // When true, the author's name is withheld from the projected response.
    anonymous: { type: Boolean, default: false },
    // The free-form idea.
    text: { type: String, required: true, trim: true, maxlength: 600 },
    // Which part of the conference the idea is about.
    category: {
      type: String,
      enum: ['program', 'venue', 'food', 'app', 'other'],
      default: 'other'
    },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // The lifecycle status, advanced by organizers.
    status: {
      type: String,
      enum: ['open', 'planned', 'done', 'declined'],
      default: 'open'
    }
  },
  { timestamps: true }
);

// The primary read path: an event's suggestions, newest first (most-upvoted
// ordering is applied in the route after projection).
SuggestionSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('Suggestion', SuggestionSchema);
