// ===== CONVENE BACKEND: models/Bookmark.js =====
// A user's saved item ("bookmark") within an event. Items are referenced loosely
// by a string id + a kind, so the same model can bookmark sessions, people,
// sponsors, papers, or posters without a hard relation. An optional note lets the
// user annotate why they saved it.
import mongoose from 'mongoose';

const BookmarkSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    itemType: {
      type: String,
      enum: ['session', 'person', 'sponsor', 'paper', 'poster'],
      required: true
    },
    itemId: { type: String, required: true },
    title: { type: String, default: '' },
    note: { type: String, default: '' }
  },
  { timestamps: true }
);

// One bookmark per (user, event, itemType, itemId) — re-saving updates in place.
BookmarkSchema.index({ user: 1, event: 1, itemType: 1, itemId: 1 }, { unique: true });

export default mongoose.model('Bookmark', BookmarkSchema);
