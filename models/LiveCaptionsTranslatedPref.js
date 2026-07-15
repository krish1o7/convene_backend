// ===== CONVENE BACKEND: models/LiveCaptionsTranslatedPref.js =====
// Remembers a single attendee's preferred caption language for an event, so the
// Live Captions (Translated) screen reopens in the language they last chose
// rather than always defaulting to English. This is owner-private state: each
// row belongs to exactly one user for one event, and is read/written only by
// that user. It is deliberately separate from the shared TranscriptLine
// collection (which holds the organizer-authored captions everyone reads) — this
// model stores nothing but a personal display preference.
import mongoose from 'mongoose';

const LiveCaptionsTranslatedPrefSchema = new mongoose.Schema(
  {
    // The attendee this preference belongs to (owner of the row).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the preference applies to (preferences are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The chosen translation language code (one of the supported set).
    lang: {
      type: String,
      enum: ['en', 'es', 'fr', 'de'],
      default: 'en'
    }
  },
  { timestamps: true }
);

// One preference per (user, event) — choosing a language upserts in place.
LiveCaptionsTranslatedPrefSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('LiveCaptionsTranslatedPref', LiveCaptionsTranslatedPrefSchema);
