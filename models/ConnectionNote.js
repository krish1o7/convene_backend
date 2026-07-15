// ===== CONVENE BACKEND: models/ConnectionNote.js =====
// A private note an attendee keeps about a person they've connected with at an
// event — the personal complement to networking. Notes are strictly owner-private:
// only the `user` who created a note can ever read, search, edit, or delete it.
// Each note records who you met (`personName`), where they're from (`company`),
// a free-form `note` to jog your memory later, and a handful of `tags` to make
// the list searchable ("investor", "follow-up", "hiring", …). Notes are scoped to
// an event so the same person met at different conferences stays separate.
import mongoose from 'mongoose';

const ConnectionNoteSchema = new mongoose.Schema(
  {
    // The owner of this note. All reads and writes are scoped to this user; a
    // note is never visible to anyone else (owner-private data).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this connection was made at (keeps the same person separate
    // across conferences).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Who you met — the searchable display name.
    personName: { type: String, required: true, trim: true, maxlength: 120 },
    // Where they're from / their affiliation.
    company: { type: String, default: '', trim: true, maxlength: 160 },
    // The free-form reminder of the conversation.
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    // Lightweight labels to organize and filter notes.
    tags: [{ type: String, trim: true, maxlength: 40 }]
  },
  { timestamps: true }
);

// The primary read path: one user's notes for an event, newest first.
ConnectionNoteSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('ConnectionNote', ConnectionNoteSchema);
