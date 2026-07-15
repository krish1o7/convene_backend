// ===== CONVENE BACKEND: routes/goals.js =====
// Conference Goals — an attendee's private checklist for an event. Each goal is
// owner-scoped: only the user who created it can read, update, or delete it.
// Goals track progress against a numeric target (a target of 1 behaves like a
// simple checkbox). List the signed-in user's goals for an event, create a new
// goal, bump its progress / mark it done, or delete it. `done` is kept in sync as
// progress reaches the target so the UI's "N of M complete" header stays honest.
import express from 'express';
import mongoose from 'mongoose';
import ConferenceGoal from '../models/ConferenceGoal.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['sessions', 'people', 'custom'];

// Shape a goal for the client, keyed by `id`.
const goalView = (g) => ({
  id: String(g._id),
  text: g.text,
  kind: g.kind,
  target: g.target,
  progress: g.progress,
  done: g.done,
  createdAt: g.createdAt
});

// GET /?event=  — the signed-in user's goals for an event, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const goals = await ConferenceGoal.find({ user: me, event }).sort({ createdAt: -1 });
  res.json(goals.map(goalView));
});

// POST /  {event, text, kind, target}  — create a new goal for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, text, kind, target } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Goal text required' });

  const safeKind = KINDS.includes(kind) ? kind : 'custom';
  const n = Number(target);
  const safeTarget = Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;

  const goal = await ConferenceGoal.create({
    user: me,
    event,
    text: text.trim(),
    kind: safeKind,
    target: safeTarget,
    progress: 0,
    done: false
  });
  res.json(goalView(goal));
});

// PATCH /:id  {progress, done}  — update a goal's progress or done state. Owner
// only. Progress is clamped into [0, target]; `done` is kept consistent so a goal
// that hits its target reads as complete even if the client didn't say so.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid goal' });
  }
  const goal = await ConferenceGoal.findById(req.params.id);
  if (!goal) return res.status(404).json({ message: 'Goal not found' });

  // Authorization: only the owner may modify their goal (prevents IDOR).
  if (String(goal.user) !== me) {
    return res.status(403).json({ message: 'Not your goal' });
  }

  const { progress, done } = req.body || {};

  if (progress !== undefined) {
    const n = Number(progress);
    if (Number.isFinite(n)) {
      goal.progress = Math.max(0, Math.min(Math.floor(n), goal.target));
    }
  }

  if (done !== undefined) {
    goal.done = !!done;
    // Marking done jumps progress to the target; un-marking leaves progress as-is.
    if (goal.done) goal.progress = goal.target;
  }

  // Keep `done` honest: reaching the target completes the goal.
  if (goal.progress >= goal.target) goal.done = true;
  else if (done === undefined) goal.done = false;

  await goal.save();
  res.json(goalView(goal));
});

// DELETE /:id  — remove a goal. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid goal' });
  }
  const goal = await ConferenceGoal.findById(req.params.id);
  if (!goal) return res.status(404).json({ message: 'Goal not found' });

  // Authorization: only the owner may delete their goal.
  if (String(goal.user) !== me) {
    return res.status(403).json({ message: 'Not your goal' });
  }

  await goal.deleteOne();
  res.json({ ok: true, id: String(goal._id) });
});

export default router;
