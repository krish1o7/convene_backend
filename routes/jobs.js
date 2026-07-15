// ===== CONVENE BACKEND: routes/jobs.js =====
// The job & opportunity board: an event-scoped, kind-filterable list of academic
// openings that any attendee can post and that only the poster can remove. The
// poster's name is resolved server-side so the client can attribute a post
// without a second lookup, and `mine` flags the viewer's own posts for the
// delete affordance.
import express from 'express';
import mongoose from 'mongoose';
import JobPost from '../models/JobPost.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['postdoc', 'faculty', 'phd', 'industry', 'internship'];

// Shape a post for the client, annotated for the signed-in user.
const jobView = (j, me) => ({
  id: String(j._id),
  title: j.title,
  org: j.org || '',
  kind: j.kind,
  location: j.location || '',
  description: j.description || '',
  link: j.link || '',
  postedByName: j.postedBy && j.postedBy.name ? j.postedBy.name : 'Attendee',
  mine: j.postedBy && String(j.postedBy._id || j.postedBy) === me,
  createdAt: j.createdAt
});

// GET /?event=&kind=  — opportunities for an event, newest first, optionally
// narrowed to a single kind.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, kind } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const filter = { event };
  if (kind && KINDS.includes(kind)) filter.kind = kind;

  const jobs = await JobPost.find(filter)
    .sort({ createdAt: -1 })
    .populate('postedBy', 'name');

  res.json(jobs.map((j) => jobView(j, me)));
});

// POST /  {event, title, org, kind, location, description, link}  — post a
// position. Defaults keep partial posts valid; an unknown kind falls back to
// 'postdoc' via the model enum default.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, title, org, kind, location, description, link } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Title required' });
  }

  const job = await JobPost.create({
    event,
    postedBy: req.user._id,
    title: title.trim(),
    org: (org || '').trim(),
    kind: KINDS.includes(kind) ? kind : 'postdoc',
    location: (location || '').trim(),
    description: (description || '').trim(),
    link: (link || '').trim()
  });

  await job.populate('postedBy', 'name');
  res.status(201).json(jobView(job, me));
});

// DELETE /:id  — only the original poster may take a position down.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  const job = await JobPost.findById(req.params.id);
  if (!job) return res.status(404).json({ message: 'Job post not found' });
  if (String(job.postedBy) !== me) {
    return res.status(403).json({ message: 'Only the poster can remove this position' });
  }
  await job.deleteOne();
  res.json({ ok: true });
});

export default router;
