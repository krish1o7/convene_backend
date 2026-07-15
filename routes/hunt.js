// ===== CONVENE BACKEND: routes/hunt.js =====
// Scavenger hunt. Organizers seed HuntTasks (each with a secret `code`);
// attendees redeem codes for points. Completions are append-only with a unique
// (user,task) guard, so a task is worth its points exactly once per attendee.
import express from 'express';
import mongoose from 'mongoose';
import HuntTask from '../models/HuntTask.js';
import HuntCompletion from '../models/HuntCompletion.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const eventOf = (v) => (v && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(v) : null);
const normCode = (v) => String(v || '').trim().toUpperCase();

// GET /?event= — the hunt board: every task for the event, each flagged with
// whether I have already completed it. Hidden field: never leak the code.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const eventId = eventOf(req.query.event);
  if (!eventId) return res.status(400).json({ message: 'event is required' });

  const [tasks, mine] = await Promise.all([
    HuntTask.find({ event: eventId }).sort({ createdAt: 1 }),
    HuntCompletion.find({ user: me, event: eventId })
  ]);
  const done = new Set(mine.map((c) => String(c.task)));

  res.json({
    tasks: tasks.map((t) => ({
      id: String(t._id),
      title: t.title,
      hint: t.hint || '',
      points: t.points,
      completed: done.has(String(t._id))
    }))
  });
});

// POST /complete {code,event} — redeem a code. Errors on unknown code or a
// repeat redemption; otherwise records the completion and returns the reward.
router.post('/complete', async (req, res) => {
  const me = req.user._id;
  const { code, event } = req.body || {};
  const eventId = eventOf(event);
  if (!eventId) return res.status(400).json({ message: 'event is required' });

  const wanted = normCode(code);
  if (!wanted) return res.status(400).json({ message: 'code is required' });

  // Case-insensitive exact match on the normalized code within this event.
  const task = await HuntTask.findOne({
    event: eventId,
    code: { $regex: `^${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }
  });
  if (!task) return res.status(404).json({ message: 'That code does not match any task.' });

  try {
    await HuntCompletion.create({ user: me, task: task._id, event: eventId });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: 'You already completed this task.' });
    }
    throw err;
  }

  await createNotification(me, {
    eventId,
    title: `+${task.points} points`,
    body: `Hunt: ${task.title}`,
    category: 'system',
    sourceType: 'hunt',
    sourceId: String(task._id)
  });

  res.json({
    task: { id: String(task._id), title: task.title, hint: task.hint || '', points: task.points, completed: true },
    points: task.points
  });
});

// GET /progress?event= — my completed count plus total points earned.
router.get('/progress', async (req, res) => {
  const me = req.user._id;
  const eventId = eventOf(req.query.event);
  if (!eventId) return res.status(400).json({ message: 'event is required' });

  const completions = await HuntCompletion.find({ user: me, event: eventId });
  const [totalTasks, agg] = await Promise.all([
    HuntTask.countDocuments({ event: eventId }),
    HuntTask.aggregate([
      { $match: { _id: { $in: completions.map((c) => c.task) } } },
      { $group: { _id: null, points: { $sum: '$points' } } }
    ])
  ]);

  res.json({
    completed: completions.length,
    totalTasks,
    totalPoints: agg.length ? agg[0].points : 0
  });
});

// POST /tasks {event,title,code,points,hint} — organizer seeds a task.
router.post('/tasks', async (req, res) => {
  const { event, title, code, points, hint } = req.body || {};
  const eventId = eventOf(event);
  if (!eventId) return res.status(400).json({ message: 'event is required' });
  if (!title || !String(title).trim()) return res.status(400).json({ message: 'title is required' });

  const cleanCode = normCode(code);
  if (!cleanCode) return res.status(400).json({ message: 'code is required' });

  const amount = Number(points);
  const task = await HuntTask.create({
    event: eventId,
    title: String(title).trim(),
    code: cleanCode,
    points: Number.isFinite(amount) && amount > 0 ? amount : 10,
    hint: String(hint || '').trim()
  });

  res.status(201).json({
    task: { id: String(task._id), title: task.title, hint: task.hint || '', points: task.points, completed: false }
  });
});

export default router;
