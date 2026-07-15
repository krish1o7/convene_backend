// ===== CONVENE BACKEND: routes/exhibitorappt.js =====
// Exhibitor Appointments — an attendee requests a 1:1 meeting with a
// sponsor/exhibitor at their booth, distinct from the fixed Sponsor Demo slots.
// Each request is owner-scoped: the route lists only the signed-in user's own
// requests for an event and lets them create new ones. Creating a request
// requires the user to have joined the event (EventMembership), so booth meeting
// requests can't be filed across events you haven't joined.
import express from 'express';
import mongoose from 'mongoose';
import ExhibitorAppointment from '../models/ExhibitorAppointment.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an appointment for the client, keyed by `id`.
const exhibitorApptView = (a) => ({
  id: String(a._id),
  sponsorName: a.sponsorName,
  preferredTime: a.preferredTime,
  topic: a.topic,
  status: a.status,
  createdAt: a.createdAt
});

// GET /?event=  — the signed-in user's own appointment requests for an event,
// newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const appts = await ExhibitorAppointment.find({ user: me, event }).sort({ createdAt: -1 });
  res.json(appts.map(exhibitorApptView));
});

// POST /  {event, sponsorName, preferredTime, topic}  — request a booth meeting.
// Requires the signed-in user to be a member of the event.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, sponsorName, preferredTime, topic } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!sponsorName || !sponsorName.trim()) {
    return res.status(400).json({ message: 'Sponsor name required' });
  }
  if (!topic || !topic.trim()) {
    return res.status(400).json({ message: 'Topic required' });
  }
  const when = new Date(preferredTime);
  if (Number.isNaN(when.getTime())) {
    return res.status(400).json({ message: 'Valid preferred time required' });
  }

  // Authorization: only attendees who've joined the event may request booth
  // meetings within it (prevents filing requests across events you haven't joined).
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to request booth appointments' });
  }

  const appt = await ExhibitorAppointment.create({
    event,
    user: me,
    sponsorName: sponsorName.trim(),
    preferredTime: when,
    topic: topic.trim(),
    status: 'requested'
  });
  res.json(exhibitorApptView(appt));
});

export default router;
