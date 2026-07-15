// ===== CONVENE BACKEND: routes/trivia.js =====
// Conference Trivia — a daily multiple-choice quiz about the conference and the
// field, with scoring. Attendees read the event's questions (each projected
// WITHOUT leaking the correct answer until they've answered it), then submit a
// single answer per question. Answering is recorded atomically — a unique
// (user, question) index plus an insert-only write means a user can never answer
// the same question twice or race themselves into a double score. The list also
// comes back with the signed-in user's running score and a small leaderboard of
// the event's top scorers, so the quiz feels competitive without a separate call.
// All reads and writes require EventMembership of the quiz's event, since the
// leaderboard exposes other attendees' identities and scores.
import express from 'express';
import mongoose from 'mongoose';
import TriviaQuestion from '../models/TriviaQuestion.js';
import TriviaAnswer from '../models/TriviaAnswer.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const LEADERBOARD_SIZE = 10;

// Shape a question for the client. The correct answer and the explanation of
// whether the user got it right are ONLY included once the user has answered —
// otherwise `correctIndex` stays null so the client cannot cheat by inspecting
// the payload. `myChoiceIndex`/`correct` reflect the user's own answer if any.
const questionView = (q, mine) => {
  const answered = !!mine;
  return {
    id: String(q._id),
    prompt: q.prompt,
    choices: q.choices || [],
    points: q.points,
    answered,
    // Withhold the correct index until the user has committed an answer.
    correctIndex: answered ? q.correctIndex : null,
    myChoiceIndex: answered ? mine.choiceIndex : null,
    correct: answered ? mine.correct : null,
    createdAt: q.createdAt
  };
};

// Compute an event's leaderboard (top scorers by total points earned) and the
// signed-in user's total score, from the answer collection in one aggregation.
const scoreboard = async (eventId, me) => {
  const rows = await TriviaAnswer.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(eventId)) } },
    {
      $group: {
        _id: '$user',
        score: { $sum: '$pointsEarned' },
        correctCount: { $sum: { $cond: ['$correct', 1, 0] } },
        answered: { $sum: 1 }
      }
    },
    { $sort: { score: -1, correctCount: -1 } }
  ]);

  const populated = await TriviaAnswer.db
    .model('User')
    .find({ _id: { $in: rows.map((r) => r._id) } }, 'name')
    .lean();
  const nameOf = new Map(populated.map((u) => [String(u._id), u.name]));

  const leaderboard = rows.slice(0, LEADERBOARD_SIZE).map((r, i) => ({
    rank: i + 1,
    userId: String(r._id),
    name: nameOf.get(String(r._id)) || 'Attendee',
    score: r.score,
    correctCount: r.correctCount,
    isMe: String(r._id) === me
  }));

  const mineRow = rows.find((r) => String(r._id) === me);
  return {
    myScore: mineRow ? mineRow.score : 0,
    myCorrectCount: mineRow ? mineRow.correctCount : 0,
    myAnsweredCount: mineRow ? mineRow.answered : 0,
    leaderboard
  };
};

// GET /?event=  — the event's trivia questions (newest first, answered-safe
// projection), plus the user's score and the event leaderboard. Requires the
// signed-in user to be a member of the event.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the leaderboard exposes other attendees' identities, so only
  // members of the event may read the quiz.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to play trivia' });
  }

  const questions = await TriviaQuestion.find({ event }).sort({ createdAt: -1 });
  const myAnswers = await TriviaAnswer.find({ user: req.user._id, event });
  const mineByQuestion = new Map(
    myAnswers.map((a) => [String(a.question), a])
  );

  const board = await scoreboard(event, me);

  res.json({
    questions: questions.map((q) =>
      questionView(q, mineByQuestion.get(String(q._id)))
    ),
    myScore: board.myScore,
    myCorrectCount: board.myCorrectCount,
    myAnsweredCount: board.myAnsweredCount,
    leaderboard: board.leaderboard
  });
});

// POST /:id/answer  {choiceIndex}  — record the user's single answer to a
// question. Rejected if they've already answered it. The `correct` flag and the
// points earned are computed server-side; the write is an insert-only operation
// guarded by the unique (user, question) index, so two concurrent submissions
// can't both succeed. Requires EventMembership of the question's event.
router.post('/:id/answer', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid question' });
  }
  const { choiceIndex } = req.body || {};
  const idx = Number(choiceIndex);
  if (!Number.isInteger(idx) || idx < 0) {
    return res.status(400).json({ message: 'Valid choiceIndex required' });
  }

  const question = await TriviaQuestion.findById(req.params.id);
  if (!question) return res.status(404).json({ message: 'Question not found' });
  if (idx >= question.choices.length) {
    return res.status(400).json({ message: 'choiceIndex out of range' });
  }

  // Authorization: only members of the question's event may answer it.
  const member = await EventMembership.findOne({ user: req.user._id, event: question.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to play trivia' });
  }

  const correct = idx === question.correctIndex;
  const pointsEarned = correct ? question.points : 0;

  // Record atomically: an insert-only write. The unique (user, question) index
  // turns a second answer (including a concurrent race) into a duplicate-key
  // error, so each user answers each question exactly once.
  let answer;
  try {
    answer = await TriviaAnswer.create({
      user: req.user._id,
      event: question.event,
      question: question._id,
      choiceIndex: idx,
      correct,
      pointsEarned
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: 'You already answered this question' });
    }
    throw err;
  }

  const board = await scoreboard(question.event, me);

  res.json({
    question: questionView(question, answer),
    myScore: board.myScore,
    myCorrectCount: board.myCorrectCount,
    myAnsweredCount: board.myAnsweredCount,
    leaderboard: board.leaderboard
  });
});

export default router;
