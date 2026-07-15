// ===== CONVENE BACKEND: routes/moderation.js =====
// Trust & safety endpoints, all scoped to the authenticated user:
//   POST   /report            — file a report against content or a person.
//   GET    /reports?event=    — organizer-only triage list for one event.
//   POST   /block { blockedId }      — block a person (idempotent).
//   DELETE /block/:blockedId         — unblock.
//   GET    /blocks            — the people I've blocked.
// Blocks are account-wide; reports are event-scoped so organizers only ever see
// their own conference's queue. Nothing here exposes another user's blocks.
import express from 'express';
import Report from '../models/Report.js';
import Block from '../models/Block.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const TARGET_TYPES = ['user', 'message', 'post', 'session'];

// Is this user an organizer of the given event? We gate the triage list on the
// EventMembership role rather than a global flag, so organizing one event never
// grants visibility into another.
async function isOrganizer(userId, eventId) {
  if (!eventId) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
}

// POST /report { event, targetType, targetId, reason }
// File a new report. Validates the target type against the whitelist and
// requires a non-empty reason — a report we can't act on isn't worth storing.
router.post('/report', async (req, res) => {
  try {
    const { event, targetType, targetId, reason } = req.body || {};

    if (!TARGET_TYPES.includes(targetType)) {
      return res.status(400).json({ message: 'Unknown target type' });
    }
    if (!targetId || !String(targetId).trim()) {
      return res.status(400).json({ message: 'A target id is required' });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'Please describe the problem' });
    }

    const report = await Report.create({
      reporter: req.user._id,
      event: event || undefined,
      targetType,
      targetId: String(targetId).trim(),
      reason: String(reason).trim()
    });

    res.status(201).json(report);
  } catch (err) {
    res.status(500).json({ message: 'Could not file your report' });
  }
});

// GET /reports?event=  — organizer triage queue for one event, newest first.
// Returns 403 to anyone who isn't an organizer of that specific event.
router.get('/reports', async (req, res) => {
  try {
    const { event } = req.query;
    if (!event) return res.status(400).json({ message: 'An event is required' });

    if (!(await isOrganizer(req.user._id, event))) {
      return res.status(403).json({ message: 'Organizer access required' });
    }

    const reports = await Report.find({ event })
      .sort({ createdAt: -1 })
      .populate('reporter', 'name email')
      .limit(500);

    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: 'Could not load reports' });
  }
});

// POST /block { blockedId } — block a person. Idempotent thanks to the unique
// index: a duplicate request returns the existing block rather than erroring.
router.post('/block', async (req, res) => {
  try {
    const { blockedId } = req.body || {};
    if (!blockedId) return res.status(400).json({ message: 'Who would you like to block?' });
    if (String(blockedId) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot block yourself' });
    }

    let block = await Block.findOne({ user: req.user._id, blocked: blockedId });
    if (!block) {
      block = await Block.create({ user: req.user._id, blocked: blockedId });
    }

    res.status(201).json(block);
  } catch (err) {
    // Duplicate-key races collapse to the same harmless outcome.
    if (err && err.code === 11000) {
      const existing = await Block.findOne({ user: req.user._id, blocked: req.body.blockedId });
      return res.status(201).json(existing);
    }
    res.status(500).json({ message: 'Could not block this person' });
  }
});

// DELETE /block/:blockedId — unblock. Succeeds whether or not a block existed,
// so the client can treat "unblock" as always-correct.
router.delete('/block/:blockedId', async (req, res) => {
  try {
    await Block.deleteOne({ user: req.user._id, blocked: req.params.blockedId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: 'Could not unblock this person' });
  }
});

// GET /blocks — the people I've blocked, with enough profile to show a name.
router.get('/blocks', async (req, res) => {
  try {
    const blocks = await Block.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate('blocked', 'name email');

    res.json(blocks);
  } catch (err) {
    res.status(500).json({ message: 'Could not load your blocked list' });
  }
});

export default router;
