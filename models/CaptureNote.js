// ===== CONVENE BACKEND: models/CaptureNote.js =====
// A quick-capture scratchpad note — a fleeting thought jotted down during an
// event, distinct from session-tied notes. Each note is owner-private: it belongs
// to exactly one user inside one event and is never shown to anyone else. Notes
// are timestamped (via `createdAt`) and can be pinned so the most important ones
// float to the top of the list. The capture surface is intentionally minimal:
// just free-form text the attendee can dump a thought into and revisit later.
import mongoose from 'mongoose';

const CaptureNoteSchema = new mongoose.Schema(
  {
    // The attendee who captured this note. Owner-private: only this user can
    // read, edit, pin, or delete it.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this note was captured during (notes are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The free-form captured thought.
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    // Pinned notes sort ahead of the rest so key thoughts stay at the top.
    pinned: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: a user's notes within an event. Pinned-first ordering
// is applied in the route after projection; this index serves the base scan.
CaptureNoteSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('CaptureNote', CaptureNoteSchema);
