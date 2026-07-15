// ===== CONVENE BACKEND: models/IdentityPrefs.js =====
// An attendee's identity preferences for an event — how they want their name
// said and what pronouns to show others. Each record is owner-scoped to a single
// user + event so a person can present differently at different conferences. It
// carries pronouns, a phonetic spelling of their name (e.g. "EE-dah oh-KON-kwoh"),
// a short pronunciation note, and a flag controlling whether any of this is shown
// to other attendees in the directory. A record is created lazily from the user's
// profile the first time they open it, so there is always something to show.
import mongoose from 'mongoose';

const IdentityPrefsSchema = new mongoose.Schema(
  {
    // The attendee who owns these prefs — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event these prefs belong to (prefs are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Pronouns shown to others (e.g. "she/her", "they/them").
    pronouns: { type: String, default: '', trim: true, maxlength: 60 },
    // Phonetic spelling of the attendee's name (e.g. "EE-dah oh-KON-kwoh").
    phoneticName: { type: String, default: '', trim: true, maxlength: 160 },
    // A short free-text note on how to say their name.
    pronunciationNote: { type: String, default: '', trim: true, maxlength: 300 },
    // Whether these prefs appear to other attendees in the directory.
    sharePublicly: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// Exactly one prefs record per user per event — also the primary read path.
IdentityPrefsSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('IdentityPrefs', IdentityPrefsSchema);
