// ===== CONVENE BACKEND: routes/reminders.js =====
// Session Reminders — an attendee's personal, custom reminders for sessions,
// distinct from the org notification center. Each reminder is owner-scoped: only
// the user who created it can read, set, or delete it. Setting a reminder upserts
// on (user, session) so re-setting a session just updates its lead time / note
// rather than duplicating. Listing resolves each reminder against its Session to
// project the session title + startTime and a computed `firesAt` = startTime minus
// the lead time, so the client can show "remind me X before" and when it fires.
import express from 'express';
import mongoose from 'mongoose';
import SessionReminder from '../models/SessionReminder.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Allowed lead times (minutes before the session) the client offers.
const LEAD_CHOICES = [5, 15, 30, 60];

// Shape a reminder for the client, keyed by `id`, resolved against its session so
// the row can show the title, start time, and the computed fire time.
const reminderView = (r, session) => {
  const startTime = session ? session.startTime : null;
  const firesAt =
    startTime ? new Date(new Date(startTime).getTime() - r.leadMinutes * 60000) : null;
  return {
    id: String(r._id),
    session: String(r.session),
    sessionTitle: session ? session.title : 'Session',
    startTime,
    leadMinutes: r.leadMinutes,
    note: r.note || '',
    firesAt,
    createdAt: r.createdAt
  };
};

// GET /?event=  — the signed-in user's reminders for an event, soonest-firing
// first, each resolved against its session for title + start + computed firesAt.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const reminders = await SessionReminder.find({ user: me, event });

  // Resolve the referenced sessions in one query, keyed by id for projection.
  const sessionIds = reminders.map((r) => r.session);
  const sessions = await Session.find({ _id: { $in: sessionIds } });
  const byId = new Map(sessions.map((s) => [String(s._id), s]));

  const out = reminders
    .map((r) => reminderView(r, byId.get(String(r.session))))
    // Soonest-firing first; reminders whose session was deleted sort last.
    .sort((a, b) => {
      if (!a.firesAt) return 1;
      if (!b.firesAt) return -1;
      return new Date(a.firesAt) - new Date(b.firesAt);
    });

  res.json(out);
});

// POST /  {session, leadMinutes, note, event}  — set (upsert) a reminder for a
// session. Owner-scoped and event-gated: the user must be a member of the event,
// and the session must belong to that event.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { session, leadMinutes, note, event } = req.body || {};

  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }

  // Authorization: only attendees of the event may set reminders for its sessions.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to set reminders' });
  }

  // The session must exist and belong to this event (prevents cross-event refs).
  const sessionDoc = await Session.findOne({ _id: session, event });
  if (!sessionDoc) {
    return res.status(404).json({ message: 'Session not found for this event' });
  }

  // Snap the lead time to an allowed choice; default to 15 minutes.
  const n = Number(leadMinutes);
  const safeLead = LEAD_CHOICES.includes(n) ? n : 15;
  const safeNote = typeof note === 'string' ? note.trim().slice(0, 280) : '';

  // Upsert on (user, session): re-setting a session updates its lead time / note
  // rather than creating a duplicate.
  const reminder = await SessionReminder.findOneAndUpdate(
    { user: me, session },
    { $set: { event, leadMinutes: safeLead, note: safeNote }, $setOnInsert: { user: me, session } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(reminderView(reminder, sessionDoc));
});

// DELETE /:id  — remove a reminder. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid reminder' });
  }
  const reminder = await SessionReminder.findById(req.params.id);
  if (!reminder) return res.status(404).json({ message: 'Reminder not found' });

  // Authorization: only the owner may delete their reminder (prevents IDOR).
  if (String(reminder.user) !== me) {
    return res.status(403).json({ message: 'Not your reminder' });
  }

  await reminder.deleteOne();
  res.json({ ok: true, id: String(reminder._id) });
});

export default router;
