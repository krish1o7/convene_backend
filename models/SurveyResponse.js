// ===== CONVENE BACKEND: models/SurveyResponse.js =====
// One user's answers to one survey. `answers` references questions by their
// index in the parent survey, so each answer carries either a rating (1–5) or
// text depending on the question type. The (survey, user) pair is unique so a
// user submits a given survey only once.
import mongoose from 'mongoose';

const SurveyAnswerSchema = new mongoose.Schema(
  {
    questionIndex: { type: Number, required: true },
    rating: { type: Number, min: 1, max: 5 },
    text: { type: String, default: '' }
  },
  { _id: false }
);

const SurveyResponseSchema = new mongoose.Schema(
  {
    survey: { type: mongoose.Schema.Types.ObjectId, ref: 'Survey', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    answers: { type: [SurveyAnswerSchema], default: [] }
  },
  { timestamps: true }
);

SurveyResponseSchema.index({ survey: 1, user: 1 }, { unique: true });

export default mongoose.model('SurveyResponse', SurveyResponseSchema);
