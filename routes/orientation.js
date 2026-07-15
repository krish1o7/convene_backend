// ===== CONVENE BACKEND: routes/orientation.js =====
// First-Timer Orientation — a friendly onboarding hub for newcomers. A fixed
// catalog of orientation steps (set up your profile, join sessions, say hi in a
// channel, visit a sponsor, attend a social) is defined here as editorial
// content, then annotated per attendee with whether each step is done. Each
// attendee also has a `wantsBuddy` flag opting in to being matched with a fellow
// first-timer; the GET surfaces a count of *other* newcomers in the same event
// who also opted in, so the screen can say "you and N others are looking". All
// state is owner-scoped: a NewcomerProgress row belongs to one (user, event).
import express from 'express';
import mongoose from 'mongoose';
import NewcomerProgress from '../models/NewcomerProgress.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The orientation step catalog — a fixed, editorial checklist shown to every
// first-timer. Keys are stable identifiers stored in `completedSteps`; the rest
// is presentation copy the client renders as tappable Cards.
const ORIENTATION_STEPS = [
  {
    key: 'profile',
    title: 'Set up your profile',
    detail: 'Add a photo and a one-line bio so people can recognise you.',
    icon: 'person.crop.circle'
  },
  {
    key: 'sessions',
    title: 'Join 3 sessions',
    detail: 'Browse the program and add a few talks to your itinerary.',
    icon: 'calendar'
  },
  {
    key: 'channel',
    title: 'Say hi in a channel',
    detail: 'Introduce yourself in a community channel — everyone was new once.',
    icon: 'bubble.left.and.bubble.right'
  },
  {
    key: 'sponsor',
    title: 'Visit a sponsor',
    detail: 'Stop by a booth in the expo hall and start a conversation.',
    icon: 'building.2'
  },
  {
    key: 'social',
    title: 'Attend a social',
    detail: 'Show up to a mixer or social — the best connections happen there.',
    icon: 'party.popper'
  }
];

const STEP_KEYS = ORIENTATION_STEPS.map((s) => s.key);

// First-timer tips — short, friendly pointers rendered as tip Cards.
const ORIENTATION_TIPS = [
  {
    key: 'tip-questions',
    title: 'Ask questions freely',
    detail: 'Speakers love curious newcomers. There are no silly questions.'
  },
  {
    key: 'tip-hallway',
    title: 'The hallway track counts',
    detail: 'Some of the best moments happen between sessions, not in them.'
  },
  {
    key: 'tip-pace',
    title: 'Pace yourself',
    detail: "You can't see everything — pick a few priorities and enjoy them."
  }
];

// Shape the orientation payload for the client, annotated for the signed-in user.
const orientationView = (progress, othersWantingBuddy) => {
  const completed = new Set((progress && progress.completedSteps) || []);
  return {
    steps: ORIENTATION_STEPS.map((s) => ({
      key: s.key,
      title: s.title,
      detail: s.detail,
      icon: s.icon,
      done: completed.has(s.key)
    })),
    tips: ORIENTATION_TIPS.map((t) => ({
      key: t.key,
      title: t.title,
      detail: t.detail
    })),
    completedCount: ORIENTATION_STEPS.filter((s) => completed.has(s.key)).length,
    totalSteps: ORIENTATION_STEPS.length,
    wantsBuddy: !!(progress && progress.wantsBuddy),
    buddiesWaiting: othersWantingBuddy
  };
};

// Fetch or lazily create the signed-in user's progress row for an event.
const ensureProgress = async (user, event) => {
  let progress = await NewcomerProgress.findOne({ user, event });
  if (!progress) {
    progress = await NewcomerProgress.create({ user, event, completedSteps: [], wantsBuddy: false });
  }
  return progress;
};

// GET /?event=  — the step catalog annotated with the user's done state, their
// buddy flag, and a count of other newcomers in this event also wanting a buddy.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const progress = await NewcomerProgress.findOne({ user: me, event });

  // How many *other* first-timers in this event have opted in to a buddy.
  const othersWantingBuddy = await NewcomerProgress.countDocuments({
    event,
    wantsBuddy: true,
    user: { $ne: me }
  });

  res.json(orientationView(progress, othersWantingBuddy));
});

// POST /step/:key/toggle  {event}  — mark an orientation step done/undone. The
// step set is toggleable, so this is idempotent per direction.
router.post('/step/:key/toggle', async (req, res) => {
  const me = req.user._id;
  const { event } = req.body || {};
  const { key } = req.params;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!STEP_KEYS.includes(key)) {
    return res.status(400).json({ message: 'Unknown orientation step' });
  }

  const progress = await ensureProgress(me, event);

  const already = progress.completedSteps.includes(key);
  if (already) {
    progress.completedSteps = progress.completedSteps.filter((k) => k !== key);
  } else {
    progress.completedSteps.push(key);
  }
  await progress.save();

  const othersWantingBuddy = await NewcomerProgress.countDocuments({
    event,
    wantsBuddy: true,
    user: { $ne: me }
  });

  res.json(orientationView(progress, othersWantingBuddy));
});

// POST /buddy  {event, wants}  — set whether the attendee wants a first-timer
// buddy. Returns the refreshed orientation payload so the count stays honest.
router.post('/buddy', async (req, res) => {
  const me = req.user._id;
  const { event, wants } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const progress = await ensureProgress(me, event);
  progress.wantsBuddy = !!wants;
  await progress.save();

  const othersWantingBuddy = await NewcomerProgress.countDocuments({
    event,
    wantsBuddy: true,
    user: { $ne: me }
  });

  res.json(orientationView(progress, othersWantingBuddy));
});

export default router;
