// ===== CONVENE BACKEND: routes/surveys.js =====
// Surveys & feedback. Attendees list an event's surveys, see which they've
// already answered, submit answers, and (organizers) author surveys and read
// aggregated results — average rating per rating-question and the collected
// free-text answers per text-question.
import express from 'express';
import mongoose from 'mongoose';
import Survey from '../models/Survey.js';
import SurveyResponse from '../models/SurveyResponse.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// List surveys for an event, newest first. Each survey is flagged with whether
// the requesting user has already responded, so the app can show a "Done" badge
// and avoid re-prompting.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event is required' });
  }
  const surveys = await Survey.find({ event }).sort({ createdAt: -1 }).lean();
  const ids = surveys.map((s) => s._id);
  const mine = await SurveyResponse.find({ survey: { $in: ids }, user: req.user._id })
    .select('survey')
    .lean();
  const responded = new Set(mine.map((r) => String(r.survey)));
  res.json(surveys.map((s) => ({ ...s, responded: responded.has(String(s._id)) })));
});

// (Organizer) Create a survey. Questions arrive as { text, type } objects; we
// normalize and keep only well-formed ones, defaulting an unknown type to text.
router.post('/', async (req, res) => {
  const { event, title, questions } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event is required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Title is required' });
  const clean = (questions || [])
    .map((q) => ({
      text: String(q?.text || '').trim(),
      type: q?.type === 'rating' ? 'rating' : 'text'
    }))
    .filter((q) => q.text);
  if (clean.length === 0) return res.status(400).json({ message: 'At least one question is required' });
  const survey = await Survey.create({ event, title: title.trim(), questions: clean });
  res.status(201).json(survey);
});

// Submit answers to a survey. Answers reference questions by index; we validate
// each against its question type (ratings clamped to 1–5, text trimmed). One
// response per user — resubmitting overwrites the previous answers.
router.post('/:id/respond', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid survey id' });
  const survey = await Survey.findById(req.params.id);
  if (!survey) return res.status(404).json({ message: 'Survey not found' });

  const incoming = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const answers = [];
  for (const a of incoming) {
    const idx = Number(a?.questionIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= survey.questions.length) continue;
    const q = survey.questions[idx];
    if (q.type === 'rating') {
      const r = Math.max(1, Math.min(5, Math.round(Number(a?.rating))));
      if (Number.isFinite(r)) answers.push({ questionIndex: idx, rating: r });
    } else {
      answers.push({ questionIndex: idx, text: String(a?.text || '').trim() });
    }
  }
  if (answers.length === 0) return res.status(400).json({ message: 'No valid answers provided' });

  const response = await SurveyResponse.findOneAndUpdate(
    { survey: survey._id, user: req.user._id },
    { survey: survey._id, user: req.user._id, answers },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  await createNotification(req.user._id, {
    eventId: survey.event,
    title: 'Thanks for your feedback',
    body: `Your response to "${survey.title}" was recorded.`,
    category: 'system',
    sourceType: 'survey',
    sourceId: String(survey._id)
  });

  res.status(201).json(response);
});

// Aggregated results for a survey: per question, average rating + count for
// rating questions, and the list of non-empty text answers for text questions.
router.get('/:id/results', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid survey id' });
  const survey = await Survey.findById(req.params.id).lean();
  if (!survey) return res.status(404).json({ message: 'Survey not found' });

  const responses = await SurveyResponse.find({ survey: survey._id }).lean();

  const results = survey.questions.map((q, idx) => {
    const answers = responses
      .map((r) => (r.answers || []).find((a) => a.questionIndex === idx))
      .filter(Boolean);
    if (q.type === 'rating') {
      const ratings = answers.map((a) => a.rating).filter((n) => Number.isFinite(n));
      const average = ratings.length ? ratings.reduce((s, n) => s + n, 0) / ratings.length : null;
      return {
        questionIndex: idx,
        text: q.text,
        type: 'rating',
        count: ratings.length,
        average: average === null ? null : Math.round(average * 100) / 100
      };
    }
    const texts = answers.map((a) => (a.text || '').trim()).filter(Boolean);
    return { questionIndex: idx, text: q.text, type: 'text', count: texts.length, answers: texts };
  });

  res.json({ surveyId: String(survey._id), title: survey.title, responseCount: responses.length, results });
});

export default router;
