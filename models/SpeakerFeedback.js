// ===== CONVENE BACKEND: models/SpeakerFeedback.js =====
// Private, constructive feedback an attendee sends to a speaker about one of
// their sessions. This is deliberately NOT public: only the sender ever reads
// back their own submissions, and the rest is routed privately to the
// speaker/organizers off-app. Each piece of feedback is tied to the event (so
// EventMembership can gate it), the user who wrote it (`fromUser`, recorded even
// for anonymous feedback so the sender can see their own history and so abuse can
// be handled), the speaker and session it concerns, a 1–5 star rating, and the
// free-form note. `anonymous` only controls whether the sender's identity is
// forwarded to the speaker; it never changes ownership server-side.
import mongoose from 'mongoose';

const SpeakerFeedbackSchema = new mongoose.Schema(
  {
    // The event this feedback was given at (the surface is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who wrote it. Recorded even when `anonymous` so the sender can
    // read back their own feedback (and only ever their own) and for abuse handling.
    fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The speaker the feedback is about (denormalized name — speakers are stored
    // as free-form names on sessions, not user refs).
    speakerName: { type: String, required: true, trim: true, maxlength: 160 },
    // The session/talk the feedback concerns.
    sessionTitle: { type: String, required: true, trim: true, maxlength: 240 },
    // A 1–5 star rating of the talk.
    rating: { type: Number, required: true, min: 1, max: 5 },
    // The free-form constructive note, sent privately to the speaker/organizers.
    text: { type: String, required: true, trim: true, maxlength: 1500 },
    // When true, the sender's identity is withheld from the speaker/organizers.
    anonymous: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The only read path: a sender's own feedback for an event, newest first.
SpeakerFeedbackSchema.index({ fromUser: 1, event: 1, createdAt: -1 });

export default mongoose.model('SpeakerFeedback', SpeakerFeedbackSchema);
