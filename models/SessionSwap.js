// ===== CONVENE BACKEND: models/SessionSwap.js =====
// Session Swap — a peer board for trading limited-capacity session seats. An
// attendee posts either an OFFER (they hold a seat they're willing to give up)
// or a REQUEST (they want a seat someone else has) for a named session. Posts
// start `open` and stay event-scoped, so only attendees of the same event see
// and act on them. When another attendee agrees to a post, it moves to `matched`
// and records who matched it (`matchedWith`), at which point it drops off the
// open board. Authors can close (delete) their own posts.
import mongoose from 'mongoose';

const SessionSwapSchema = new mongoose.Schema(
  {
    // The event this swap post belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who posted it. Used to attribute the post and to gate
    // author-only actions (matching is forbidden on your own post; delete is
    // author-only).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Whether the author is giving up a seat (offer) or wants one (request).
    kind: {
      type: String,
      enum: ['offer', 'request'],
      required: true
    },
    // The session the seat is for (free-form so it works for any program shape).
    sessionTitle: { type: String, required: true, trim: true, maxlength: 200 },
    // An optional note (timing, constraints, what they'll swap for, etc.).
    note: { type: String, default: '', trim: true, maxlength: 600 },
    // The lifecycle status. `open` posts show on the board; `matched` posts are
    // paired off; `closed` is reserved for a soft retire (deletes hard-remove).
    status: {
      type: String,
      enum: ['open', 'matched', 'closed'],
      default: 'open'
    },
    // The attendee who matched this post, set when status flips to `matched`.
    matchedWith: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

// The primary read path: an event's open posts, newest first.
SessionSwapSchema.index({ event: 1, status: 1, createdAt: -1 });

export default mongoose.model('SessionSwap', SessionSwapSchema);
