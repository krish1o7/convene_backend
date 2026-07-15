// ===== CONVENE BACKEND: models/Collection.js =====
// A Bookmark Collection — a user's private, named folder for organizing the
// sessions they've saved for a single event. Each collection is owner-scoped:
// only the user who created it can read, rename, recolor, fill, or delete it.
// `sessionIds` is a set of Session references the user has filed into the folder;
// it's toggled (add/remove) so each session appears at most once per collection.
// `color` is a free-form swatch token the client maps to a brand color so the
// folder Cards read at a glance.
import mongoose from 'mongoose';

const CollectionSchema = new mongoose.Schema(
  {
    // The owner — collections are private to the user who created them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event whose sessions this collection organizes (collections are
    // event-scoped so a user's folders don't bleed across conferences).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The folder's display name.
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // A swatch token the client maps to a brand color for the Card.
    color: {
      type: String,
      enum: ['primary', 'secondary', 'accent', 'danger'],
      default: 'primary'
    },
    // The set of sessions filed into this folder, toggled on add/remove.
    sessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Session' }]
  },
  { timestamps: true }
);

// The primary read path: a user's collections for an event, newest first.
CollectionSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('Collection', CollectionSchema);
