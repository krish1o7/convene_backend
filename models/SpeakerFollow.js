// ===== CONVENE BACKEND: models/SpeakerFollow.js =====
// A user's follow of a speaker within an event. Speakers in this app aren't a
// collection of their own — they're plain name strings on Session documents
// (Session.speakers: [String]). So "following a speaker" is recorded here as a
// (user, event, speakerName) triple: one row per person the user follows, scoped
// to the event the speaker appears in. The triple is unique so a follow is
// idempotent (following twice is a no-op) and "do I follow this speaker?" is a
// cheap existence check. Speaker profiles themselves are derived at read time by
// aggregating the event's sessions; this model only stores the follow edges.
import mongoose from 'mongoose';

const SpeakerFollowSchema = new mongoose.Schema(
  {
    // The user doing the following.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the followed speaker appears in (follows are event-scoped, since
    // the same name could appear across unrelated events).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The speaker's display name, matched against Session.speakers entries.
    speakerName: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

// One follow edge per (user, event, speakerName): keeps follows idempotent and
// makes "am I following?" a unique-key lookup.
SpeakerFollowSchema.index({ user: 1, event: 1, speakerName: 1 }, { unique: true });

export default mongoose.model('SpeakerFollow', SpeakerFollowSchema);
