// ===== CONVENE BACKEND: routes/mentorship.js =====
// Mentorship matching inside an event — distinct from general networking. People
// publish a MentorProfile declaring whether they mentor, seek mentoring, or
// both, plus their topics and (for mentors) a capacity. The list returns the
// available mentors for an event, each annotated with how many spots are filled,
// the total, and whether the signed-in requester has already requested them.
// Requesting a mentor pushes the requester onto that mentor's filled set
// (idempotent) and notifies the mentor via the 'networking' category, while
// respecting the mentor's capacity.
import express from 'express';
import mongoose from 'mongoose';
import MentorProfile from '../models/MentorProfile.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a mentor profile for the client, annotated for the signed-in user.
const mentorView = (p, me) => {
  const filled = (p.menteeOf || []).length;
  return {
    id: String(p._id),
    userName: p.user && p.user.name ? p.user.name : 'Mentor',
    role: p.role,
    topics: p.topics || [],
    bio: p.bio || '',
    currentCapacity: filled,
    totalCapacity: p.capacity,
    full: filled >= p.capacity,
    requested: (p.menteeOf || []).some((u) => String(u._id || u) === me),
    isMe: p.user && String(p.user._id || p.user) === me,
    createdAt: p.createdAt
  };
};

// Shape the signed-in user's own profile for the client (the "My Profile" form).
const myProfileView = (p) => ({
  id: String(p._id),
  role: p.role,
  topics: p.topics || [],
  bio: p.bio || '',
  capacity: p.capacity,
  menteeCount: (p.menteeOf || []).length
});

// GET /?event=  — the available mentors for an event (role mentor or both),
// newest first, each annotated with filled/total spots and whether I requested.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const mentors = await MentorProfile.find({ event, role: { $in: ['mentor', 'both'] } })
    .sort({ createdAt: -1 })
    .populate('user', 'name');
  res.json(mentors.map((p) => mentorView(p, me)));
});

// GET /me?event=  — the signed-in user's own profile for this event, or null if
// they haven't created one yet (so the form can render empty).
router.get('/me', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const profile = await MentorProfile.findOne({ user: me, event });
  res.json(profile ? myProfileView(profile) : null);
});

// POST /profile  {role, topics, bio, capacity, event}  — create or update the
// requester's own mentorship profile (upsert, one per user per event).
router.post('/profile', async (req, res) => {
  const me = String(req.user._id);
  const { role, topics, bio, capacity, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (role && !['mentor', 'mentee', 'both'].includes(role)) {
    return res.status(400).json({ message: 'Invalid role' });
  }

  // Normalize topics to a trimmed, non-empty list.
  const cleanTopics = Array.isArray(topics)
    ? topics.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
    : [];
  const cleanCapacity = Number.isFinite(Number(capacity))
    ? Math.max(0, Math.min(50, Math.round(Number(capacity))))
    : 3;

  const profile = await MentorProfile.findOneAndUpdate(
    { user: req.user._id, event },
    {
      $set: {
        role: role || 'mentee',
        topics: cleanTopics,
        bio: (bio || '').trim().slice(0, 600),
        capacity: cleanCapacity
      },
      $setOnInsert: { user: req.user._id, event }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(myProfileView(profile));
});

// POST /:mentorId/request  — a mentee requests a mentor. Idempotent, respects
// the mentor's capacity, and notifies the mentor under the 'networking'
// category. You can't request yourself.
router.post('/:mentorId/request', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.mentorId)) {
    return res.status(400).json({ message: 'Invalid mentor' });
  }
  const profile = await MentorProfile.findById(req.params.mentorId).populate('user', 'name');
  if (!profile) return res.status(404).json({ message: 'Mentor not found' });
  if (!['mentor', 'both'].includes(profile.role)) {
    return res.status(400).json({ message: 'This person is not offering mentorship' });
  }
  if (String(profile.user._id || profile.user) === me) {
    return res.status(400).json({ message: "You can't request yourself" });
  }

  const already = profile.menteeOf.some((u) => String(u._id || u) === me);
  if (!already) {
    if (profile.menteeOf.length >= profile.capacity) {
      return res.status(409).json({ message: 'This mentor is at full capacity' });
    }
    profile.menteeOf.push(req.user._id);
    await profile.save();

    // Notify the mentor that someone wants their guidance.
    await createNotification(profile.user._id || profile.user, {
      eventId: String(profile.event),
      title: `${req.user.name || 'Someone'} requested you as a mentor`,
      body: 'Open Mentorship to see who would like your guidance.',
      category: 'networking',
      sourceType: 'mentorProfile',
      sourceId: String(profile._id)
    });
  }

  res.json(mentorView(profile, me));
});

export default router;
