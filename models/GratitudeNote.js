// ===== CONVENE BACKEND: models/GratitudeNote.js =====
// A note on an event's gratitude wall — a short, public thank-you or shout-out
// to a person, a volunteer, or an organizer. Any attendee can post one, address
// it to a named recipient, and optionally sign it anonymously (the author is
// still recorded server-side so the server can tell the author apart for
// `isMine` and abuse handling, but is never attributed to the client). Other
// attendees "heart" a note to amplify it; `hearts` is a toggleable set of users,
// so each person counts exactly once and "did I heart it?" is a cheap membership
// test.
import mongoose from 'mongoose';

const GratitudeNoteSchema = new mongoose.Schema(
  {
    // The event this note belongs to (the wall is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who posted it. Recorded even for anonymous notes so the
    // server can still tell the author apart (for `isMine`) and handle abuse.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // When true, the author's name is withheld from the projected response.
    anonymous: { type: Boolean, default: false },
    // Who the thank-you is addressed to — a free-form name (a person, a team,
    // the volunteers, the organizers).
    toName: { type: String, required: true, trim: true, maxlength: 120 },
    // The body of the shout-out.
    text: { type: String, required: true, trim: true, maxlength: 600 },
    // The set of users who hearted this note, toggled on heart and counted for
    // the badge.
    hearts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's notes, newest first.
GratitudeNoteSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('GratitudeNote', GratitudeNoteSchema);
