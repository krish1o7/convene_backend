// ===== CONVENE BACKEND: models/SpeakerQuestion.js =====
// A pre-submitted question for a speaker / session — distinct from live, in-room
// Q&A. Ahead of a talk, attendees queue questions and upvote each other's so the
// most-wanted ones float to the top; the speaker (or an organizer) can later mark
// one `answered`. Questions are event-scoped and optionally pinned to a specific
// session. `upvotes` is a toggleable set of users, so each person counts exactly
// once and "did I vote?" is a cheap membership test. An author may post
// `anonymous`, in which case the client hides their name but `isMine` still lets
// them recognize their own question.
import mongoose from 'mongoose';

const SpeakerQuestionSchema = new mongoose.Schema(
  {
    // The event this question belongs to (questions are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session the question is aimed at; optional so general questions are allowed.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
    // The speaker the question is for (denormalized name, since speakers are
    // stored as plain strings on a Session rather than as User refs).
    speakerName: { type: String, default: '', trim: true, maxlength: 140 },
    // The attendee who asked it.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // When true the client hides the author's name; `isMine` still resolves it.
    anonymous: { type: Boolean, default: false },
    // The question text itself.
    text: { type: String, required: true, trim: true, maxlength: 800 },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // Whether a speaker / organizer has marked this as answered.
    answered: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: an event's (optionally session-filtered) questions.
SpeakerQuestionSchema.index({ event: 1, session: 1, createdAt: -1 });

export default mongoose.model('SpeakerQuestion', SpeakerQuestionSchema);
