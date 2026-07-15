// ===== CONVENE BACKEND: models/TriviaQuestion.js =====
// A single daily trivia question for an event's quiz. Each question is a
// multiple-choice prompt about the conference or the field, with a fixed set of
// choices, the index of the correct one, and a point value awarded for a correct
// answer. The question is event-scoped so each event runs its own quiz. The
// `correctIndex` is never leaked to a client that hasn't answered yet — that
// projection happens in the route, not the model.
import mongoose from 'mongoose';

const TriviaQuestionSchema = new mongoose.Schema(
  {
    // The event this question belongs to (the quiz is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The question text shown to attendees.
    prompt: { type: String, required: true, trim: true, maxlength: 400 },
    // The multiple-choice options, in display order.
    choices: {
      type: [{ type: String, trim: true, maxlength: 200 }],
      required: true
    },
    // The index into `choices` of the correct answer (withheld from clients who
    // have not yet answered).
    correctIndex: { type: Number, required: true, min: 0 },
    // Points awarded for answering this question correctly.
    points: { type: Number, default: 10, min: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's questions, newest first.
TriviaQuestionSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('TriviaQuestion', TriviaQuestionSchema);
