// ===== CONVENE BACKEND: models/ReadingListItem.js =====
// A "papers to read later" queue an attendee keeps across an event's program —
// their private reading list. Each item is owner-scoped (it belongs to a single
// user + event) and captures a paper's title, its authors, and an optional
// reference back to the session it was presented in. Items start unread and flip
// to read once the attendee has gotten to them; `addedAt` records when it was
// queued so the list can keep a stable, oldest-first ordering within each
// read/unread group.
import mongoose from 'mongoose';

const ReadingListItemSchema = new mongoose.Schema(
  {
    // The attendee who owns this item — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event whose program this paper belongs to (the list is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The paper's title.
    title: { type: String, required: true, trim: true, maxlength: 300 },
    // The paper's authors, as a free-form line (e.g. "A. Smith, B. Jones").
    authors: { type: String, default: '', trim: true, maxlength: 400 },
    // An optional reference to the session the paper was presented in. Kept as a
    // free-form string so items can be added from Proceedings without a hard ref.
    sessionRef: { type: String, default: '', trim: true, maxlength: 200 },
    // Whether the attendee has read the paper yet.
    read: { type: Boolean, default: false },
    // When the item was queued — drives oldest-first ordering within each group.
    addedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// The primary read path: a user's items within an event, unread-first ordering is
// applied in the route; the index keeps the per-user/event scan cheap.
ReadingListItemSchema.index({ user: 1, event: 1, read: 1, addedAt: 1 });
// Discourage duplicate queue entries for the same paper for a given user+event.
ReadingListItemSchema.index({ user: 1, event: 1, title: 1 }, { unique: true });

export default mongoose.model('ReadingListItem', ReadingListItemSchema);
