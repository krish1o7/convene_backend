// ===== CONVENE BACKEND: models/TimeCapsuleNote.js =====
// A Time Capsule note — a private message an attendee writes to their future
// self, sealed until a chosen delivery date (typically after the conference).
// Each note is owner-scoped: only its author can read, create, or delete it. A
// note stays "locked" until `deliverAfter` passes, at which point the client is
// allowed to reveal its text; the `delivered` flag records whether a delivery
// side-effect (e.g. a notification) has already fired so it only happens once.
import mongoose from 'mongoose';

const TimeCapsuleNoteSchema = new mongoose.Schema(
  {
    // The author of the note — the only person who may ever read it.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this reflection was written during (scopes the list).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The reflective message to the future self.
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    // When the note unlocks; until this moment the text stays sealed in the UI.
    deliverAfter: { type: Date, required: true },
    // Whether the one-time delivery side-effect has already fired for this note.
    delivered: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: a user's notes for an event, soonest-to-unlock first.
TimeCapsuleNoteSchema.index({ user: 1, event: 1, deliverAfter: 1 });

export default mongoose.model('TimeCapsuleNote', TimeCapsuleNoteSchema);
