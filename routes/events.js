// ===== CONVENE BACKEND: routes/events.js =====
import express from 'express';
import Event from '../models/Event.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { slugify } from '../utils/slugify.js';
import Invite from '../models/Invite.js';
import { authMiddleware } from '../middleware/auth.js';


const router = express.Router();

// List all events (browse).
router.get('/', async (_req, res) => {
  const events = await Event.find().sort({ startDate: 1 });
  res.json(events);
});

// Join an event by its code (case-insensitive).
router.post('/join', authMiddleware, async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ message: 'Event code required' });
  const event = await Event.findOne({ joinCode: code });
  if (!event) return res.status(404).json({ message: 'No event found for that code' });
  // Record membership so the event shows in "My Events" (idempotent).
  await EventMembership.findOneAndUpdate(
    { user: req.user._id, event: event._id },
    { $setOnInsert: { role: 'attendee' } },
    { upsert: true }
  );
  res.json(event);
});

// Organizer: create an event (so conferences can be loaded in-product, not just
// via the seed script). Generates a unique slug from the name.
router.post('/', authMiddleware, async (req, res) => {
  const { name, description = '', mode = 'in_person', locationName = '', timezone = 'UTC', startDate, endDate } = req.body || {};
  if (!name) return res.status(400).json({ message: 'name required' });
  let slug = slugify(name);
  let n = 1;
  while (await Event.findOne({ slug })) slug = `${slugify(name)}-${n++}`;
  // Generate a unique, human-friendly join code.
  const gen = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  let joinCode = gen();
  while (await Event.findOne({ joinCode })) joinCode = gen();
  const event = await Event.create({ name, slug, joinCode, description, mode, locationName, timezone, startDate, endDate });
  res.json(event);
});

// Organizer: add a session to an event.
router.post('/:id/sessions', authMiddleware, async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: 'Event not found' });
  const { title, abstract = '', track = '', room = '', speakers = [], tags = [], startTime, endTime } = req.body || {};
  if (!title || !startTime || !endTime) return res.status(400).json({ message: 'title, startTime, endTime required' });
  const session = await Session.create({ event: event._id, title, abstract, track, room, speakers, tags, startTime, endTime });
  res.json(session);
});

// One event by id.
router.get('/:id', async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: 'Event not found' });
  res.json(event);
});

// All sessions for an event, ordered by start time.
router.get('/:id/sessions', async (req, res) => {
  const sessions = await Session.find({ event: req.params.id }).sort({ startTime: 1 });
  res.json(sessions);
});

// Personalized "where should I be" recommendations.
// Scores each session by how many of its tags overlap the user's interests,
// then returns the best non-conflicting session per time slot.
router.get('/:id/recommendations', authMiddleware, async (req, res) => {
  const interests = new Set((req.user.interests || []).map((t) => t.toLowerCase()));
  const sessions = await Session.find({ event: req.params.id }).sort({ startTime: 1 });

  const scored = sessions.map((s) => {
    const overlap = (s.tags || []).filter((t) => interests.has(String(t).toLowerCase())).length;
    return { session: s, score: overlap };
  });

  // Group by start slot; within each slot recommend the highest-scoring session.
  const bySlot = new Map();
  for (const item of scored) {
    const slot = new Date(item.session.startTime).toISOString();
    const current = bySlot.get(slot);
    if (!current || item.score > current.score) bySlot.set(slot, item);
  }

  const picks = [...bySlot.values()]
    .filter((item) => item.score > 0)
    .sort((a, b) => new Date(a.session.startTime) - new Date(b.session.startTime))
    .map((item) => ({ session: item.session, score: item.score }));

  res.json(picks);
});

// Organizer: update a session.
router.patch('/:id/sessions/:sessionId', authMiddleware, async (req, res) => {
  const session = await Session.findOne({ _id: req.params.sessionId, event: req.params.id });
  if (!session) return res.status(404).json({ message: 'Session not found' });
  
  const { title, abstract, track, room, speakers, tags, startTime, endTime } = req.body || {};
  if (title !== undefined) session.title = title;
  if (abstract !== undefined) session.abstract = abstract;
  if (track !== undefined) session.track = track;
  if (room !== undefined) session.room = room;
  if (speakers !== undefined) session.speakers = speakers;
  if (tags !== undefined) session.tags = tags;
  if (startTime !== undefined) session.startTime = startTime;
  if (endTime !== undefined) session.endTime = endTime;

  await session.save();
  res.json(session);
});

// Organizer: delete a session.
router.delete('/:id/sessions/:sessionId', authMiddleware, async (req, res) => {
  const result = await Session.deleteOne({ _id: req.params.sessionId, event: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ message: 'Session not found' });
  res.json({ success: true });
});

// Organizer: list invites.
router.get('/:id/invites', authMiddleware, async (req, res) => {
  const invites = await Invite.find({ event: req.params.id }).sort({ createdAt: -1 });
  // Map _id to id so frontend Invite type is satisfied
  res.json(invites.map(inv => ({
    id: String(inv._id),
    email: inv.email,
    status: inv.status,
    sentAt: inv.sentAt
  })));
});

// Organizer: create invites.
router.post('/:id/invites', authMiddleware, async (req, res) => {
  const { emails } = req.body || {};
  if (!Array.isArray(emails) || emails.length === 0) {
    return res.status(400).json({ message: 'Emails array required' });
  }
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: 'Event not found' });

  const created = [];
  for (const email of emails) {
    try {
      const inv = await Invite.findOneAndUpdate(
        { event: event._id, email },
        { $setOnInsert: { status: 'pending' } },
        { upsert: true, new: true }
      );
      created.push({
        id: String(inv._id),
        email: inv.email,
        status: inv.status,
        sentAt: inv.sentAt
      });
    } catch (err) {
      console.error(`Failed to invite ${email}`, err);
    }
  }
  res.json(created);
});

// Organizer: revoke invite.
router.delete('/:id/invites/:inviteId', authMiddleware, async (req, res) => {
  const result = await Invite.deleteOne({ _id: req.params.inviteId, event: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ message: 'Invite not found' });
  res.json({ success: true });
});

export default router;
