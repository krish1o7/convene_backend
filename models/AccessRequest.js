// ===== CONVENE BACKEND: models/AccessRequest.js =====
// An access-services request — an attendee asking the organizers to arrange an
// accommodation for an event (a sign-language interpreter, live captioning,
// assistive seating, a guide, or something else described in a note). The request
// is private to its author: only they (and the event's organizers) ever see it.
// A request may be tied to a specific session, or left general for the whole
// event. Organizers move it through a lightweight lifecycle
// (requested → arranged/declined) so the attendee can see it's being handled.
import mongoose from 'mongoose';

const AccessRequestSchema = new mongoose.Schema(
  {
    // The attendee who filed the request. Owner-private: this is the only person
    // (besides organizers) who can read it back.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the accommodation is for (requests are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Optionally pinned to one session; null means it's for the whole event.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', default: null },
    // The kind of access service being requested.
    kind: {
      type: String,
      enum: ['sign_interpreter', 'captioning', 'assistive_seating', 'guide', 'other'],
      default: 'other'
    },
    // A free-form note with the specifics (preferred language, seating needs, etc.).
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    // The lifecycle status, advanced by organizers.
    status: {
      type: String,
      enum: ['requested', 'arranged', 'declined'],
      default: 'requested'
    }
  },
  { timestamps: true }
);

// The primary read paths: a user's own requests for an event, and an organizer's
// view of all requests for an event — both newest first.
AccessRequestSchema.index({ user: 1, event: 1, createdAt: -1 });
AccessRequestSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('AccessRequest', AccessRequestSchema);
