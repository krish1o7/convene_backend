// ===== CONVENE BACKEND: routes/agenda.js =====
// The signed-in user's saved sessions ("My Agenda"), with conflict flagging.
import express from 'express';
import SavedSession from '../models/SavedSession.js';
import Session from '../models/Session.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Two sessions conflict if their time ranges overlap.
const overlaps = (a, b) =>
  new Date(a.startTime) < new Date(b.endTime) && new Date(b.startTime) < new Date(a.endTime);

// GET the user's agenda. Each session is flagged `conflict: true` if it
// overlaps another saved session — the core value of personalized scheduling.
router.get('/', async (req, res) => {
  const saved = await SavedSession.find({ user: req.user._id }).populate('session');
  const sessions = saved.map((s) => s.session).filter(Boolean);
  sessions.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  const result = sessions.map((s) => {
    const conflict = sessions.some((other) => String(other._id) !== String(s._id) && overlaps(s, other));
    return { ...s.toObject(), conflict };
  });
  res.json(result);
});

// Save a session to the agenda.
router.post('/:sessionId', async (req, res) => {
  const session = await Session.findById(req.params.sessionId);
  if (!session) return res.status(404).json({ message: 'Session not found' });
  try {
    await SavedSession.create({ user: req.user._id, session: session._id });
    // Traceable, mute-aware reminder so the control center has real content.
    await createNotification(req.user._id, {
      eventId: session.event,
      title: `Reminder set: ${session.title}`,
      body: `${session.room || ''} · starts ${new Date(session.startTime).toLocaleString()}`.trim(),
      category: 'agenda',
      sourceType: 'session',
      sourceId: String(session._id)
    });
  } catch (err) {
    if (err.code !== 11000) throw err; // ignore duplicate saves
  }
  res.json({ ok: true });
});

// Remove a session from the agenda.
router.delete('/:sessionId', async (req, res) => {
  await SavedSession.deleteOne({ user: req.user._id, session: req.params.sessionId });
  res.json({ ok: true });
});

export default router;
