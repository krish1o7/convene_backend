// ===== CONVENE BACKEND: routes/applications.js =====
// Application Tracker — an attendee's private pipeline for the job/opportunity
// applications they're chasing during an event (the personal companion to the
// public opportunity board). Every application is owner-scoped: only the user
// who created it can list, update, or delete it — there is no shared or limited
// state here, so all of these are owner checks (no EventMembership gating, no
// capacity guards). List the signed-in user's applications for an event, create
// a new one, advance its stage / edit its note, or delete it.
import express from 'express';
import mongoose from 'mongoose';
import JobApplication from '../models/JobApplication.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const STAGES = ['interested', 'applied', 'interviewing', 'offer', 'rejected'];

// Shape an application for the client, keyed by `id`.
const applicationView = (a) => ({
  id: String(a._id),
  company: a.company,
  role: a.role,
  stage: a.stage,
  note: a.note || '',
  link: a.link || '',
  createdAt: a.createdAt
});

// GET /?event=  — the signed-in user's applications for an event, grouped/sorted
// by stage (pipeline order) and newest-first within a stage.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const applications = await JobApplication.find({ user: me, event }).sort({ createdAt: -1 });

  // Order by pipeline stage first, then keep newest-first within each stage.
  const stageRank = (s) => {
    const i = STAGES.indexOf(s);
    return i === -1 ? STAGES.length : i;
  };
  const shaped = applications
    .map(applicationView)
    .sort((a, b) =>
      stageRank(a.stage) - stageRank(b.stage) ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, company, role, stage, note, link}  — track a new application
// for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, company, role, stage, note, link } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!company || !company.trim()) return res.status(400).json({ message: 'Company required' });
  if (!role || !role.trim()) return res.status(400).json({ message: 'Role required' });

  const safeStage = STAGES.includes(stage) ? stage : 'interested';

  const application = await JobApplication.create({
    user: me,
    event,
    company: company.trim(),
    role: role.trim(),
    stage: safeStage,
    note: typeof note === 'string' ? note.trim() : '',
    link: typeof link === 'string' ? link.trim() : ''
  });
  res.json(applicationView(application));
});

// PATCH /:id  {stage, note}  — advance the stage or edit the note. Owner only.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid application' });
  }
  const application = await JobApplication.findById(req.params.id);
  if (!application) return res.status(404).json({ message: 'Application not found' });

  // Authorization: only the owner may modify their application (prevents IDOR).
  if (String(application.user) !== me) {
    return res.status(403).json({ message: 'Not your application' });
  }

  const { stage, note } = req.body || {};

  if (stage !== undefined) {
    if (!STAGES.includes(stage)) {
      return res.status(400).json({ message: 'Valid stage required' });
    }
    application.stage = stage;
  }

  if (note !== undefined) {
    application.note = typeof note === 'string' ? note.trim() : '';
  }

  await application.save();
  res.json(applicationView(application));
});

// DELETE /:id  — remove an application. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid application' });
  }
  const application = await JobApplication.findById(req.params.id);
  if (!application) return res.status(404).json({ message: 'Application not found' });

  // Authorization: only the owner may delete their application.
  if (String(application.user) !== me) {
    return res.status(403).json({ message: 'Not your application' });
  }

  await application.deleteOne();
  res.json({ ok: true, id: String(application._id) });
});

export default router;
