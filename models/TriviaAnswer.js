// ===== CONVENE BACKEND: models/TriviaAnswer.js =====
// A single attendee's answer to a single trivia question. Each user may answer a
// given question exactly once — enforced by a unique compound index on
// (user, question) — so scores can't be farmed by re-answering. The chosen
// choice index and a server-computed `correct` flag are stored so the quiz can
// reconstruct the user's history, total score, and the event leaderboard. The
// answer also records the question's `points` at answer time so scoring is stable
// even if the question is later re-pointed.
import mongoose from 'mongoose';

const TriviaAnswerSchema = new mongoose.Schema(
  {
    // The attendee who answered.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the answered question belongs to (denormalized for fast
    // per-event score/leaderboard aggregation).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The question that was answered.
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'TriviaQuestion', required: true },
    // The index into the question's choices that the user picked.
    choiceIndex: { type: Number, required: true, min: 0 },
    // Whether the chosen index matched the question's correct index, computed on
    // the server when the answer was recorded.
    correct: { type: Boolean, required: true, default: false },
    // Points earned for this answer (the question's points if correct, else 0),
    // snapshotted at answer time so totals are stable.
    pointsEarned: { type: Number, required: true, default: 0, min: 0 }
  },
  { timestamps: true }
);

// One answer per user per question — the atomic guard against double-answering.
TriviaAnswerSchema.index({ user: 1, question: 1 }, { unique: true });
// Leaderboard / score read path: all answers for an event.
TriviaAnswerSchema.index({ event: 1, user: 1 });

export default mongoose.model('TriviaAnswer', TriviaAnswerSchema);
