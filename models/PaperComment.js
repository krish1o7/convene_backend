// ===== CONVENE BACKEND: models/PaperComment.js =====
// A threaded discussion comment on a proceedings paper / session. Each comment
// belongs to an event and a specific session (the paper under discussion). Any
// attendee of the event can post a top-level comment or reply to another
// comment, optionally anonymously (the author is still recorded server-side for
// `isMine` and abuse handling, but never attributed to the client). Threading is
// expressed by `parent`: a null parent is a top-level comment, otherwise the
// comment is a reply to the referenced comment. The route returns a flat,
// oldest-first list carrying parent ids so the client can assemble the tree.
import mongoose from 'mongoose';

const PaperCommentSchema = new mongoose.Schema(
  {
    // The event this discussion belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session / paper being discussed.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // The attendee who posted it. Recorded even for anonymous posts so the
    // server can still tell the author apart (for `isMine`) and handle abuse.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // When true, the author's name is withheld from the projected response.
    anonymous: { type: Boolean, default: false },
    // The comment body.
    text: { type: String, required: true, trim: true, maxlength: 1200 },
    // The comment this one replies to. Null for a top-level comment.
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'PaperComment', default: null }
  },
  { timestamps: true }
);

// The primary read path: a session's comments, oldest first, so the client can
// thread them in order.
PaperCommentSchema.index({ session: 1, createdAt: 1 });

export default mongoose.model('PaperComment', PaperCommentSchema);
