// ===== CONVENE BACKEND: models/TemplatedNote.js =====
// A structured, owner-private note an attendee fills in from a fixed template
// (e.g. "Talk notes" with Key idea / Methods / Questions / Follow-ups). The note
// is scoped to a single user and event, points loosely at a session via a free
// `sessionRef` string (no hard ref, so it survives renamed/removed sessions),
// and stores its filled-in fields as a flat object of fieldKey -> text. The
// template catalog itself lives in the route as static data; this model only
// holds what the user actually wrote. A user has at most one saved note per
// (template, sessionRef) pair, so saving the same template for the same session
// upserts rather than piling up duplicates.
import mongoose from 'mongoose';

const TemplatedNoteSchema = new mongoose.Schema(
  {
    // The owner of this note. All reads/writes are owner-scoped (private notes).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the note belongs to (notes are event-scoped per user).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which static template this note was built from (validated against the
    // catalog in the route). Stored so the UI can render the right field labels.
    templateKey: { type: String, required: true, trim: true },
    // A free-form reference to the session/talk/poster this note is about. Kept
    // as a string (a title or id) so it does not break if the session changes.
    sessionRef: { type: String, default: '', trim: true, maxlength: 200 },
    // The filled-in fields: an object of fieldKey -> text. Mixed because the set
    // of keys is defined by the chosen template, not by this schema.
    fields: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

// The primary read path: a user's notes for an event, newest first.
TemplatedNoteSchema.index({ user: 1, event: 1, updatedAt: -1 });

// At most one saved note per user, event, template, and session — saving again
// updates the existing note (owner upsert) instead of creating a duplicate.
TemplatedNoteSchema.index(
  { user: 1, event: 1, templateKey: 1, sessionRef: 1 },
  { unique: true }
);

export default mongoose.model('TemplatedNote', TemplatedNoteSchema);
