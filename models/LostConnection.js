// ===== CONVENE BACKEND: models/LostConnection.js =====
// Lost Connections — an "I met someone but lost their info" board scoped to an
// event. An attendee posts a description of someone they met (where they met and
// what they remember) hoping that person, or someone who knows them, sees it.
// Another attendee claims "that's me" to reconnect, which flips the post to
// `reconnected` and records who claimed it. The poster is always recorded so the
// server can tell their own posts apart (for `isMine`) and so only the poster can
// delete their post.
import mongoose from 'mongoose';

const LostConnectionSchema = new mongoose.Schema(
  {
    // The event this post belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who posted the description (the person looking to reconnect).
    poster: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Where they met — a short free-form locator (e.g. "coffee break, Hall B").
    whereMet: { type: String, required: true, trim: true, maxlength: 200 },
    // What they remember about the person they're trying to find.
    description: { type: String, required: true, trim: true, maxlength: 600 },
    // The lifecycle status: still looking (open) or matched up (reconnected).
    status: {
      type: String,
      enum: ['open', 'reconnected'],
      default: 'open'
    },
    // The attendee who claimed "that's me", set when the post is reconnected.
    claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

// The primary read path: an event's open posts, newest first.
LostConnectionSchema.index({ event: 1, status: 1, createdAt: -1 });

export default mongoose.model('LostConnection', LostConnectionSchema);
