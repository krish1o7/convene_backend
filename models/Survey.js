// ===== CONVENE BACKEND: models/Survey.js =====
// An organizer-authored feedback survey for an event. Each survey is a small
// ordered list of questions; a question is either a 1–5 rating or free text.
// Responses live in the separate SurveyResponse model so a survey stays light
// and results can be aggregated by scanning responses.
import mongoose from 'mongoose';

const SurveyQuestionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    type: { type: String, enum: ['rating', 'text'], default: 'rating' }
  },
  { _id: false }
);

const SurveySchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    title: { type: String, required: true },
    questions: { type: [SurveyQuestionSchema], default: [] }
  },
  { timestamps: true }
);

export default mongoose.model('Survey', SurveySchema);
