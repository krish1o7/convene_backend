// ===== CONVENE BACKEND: routes/accessrequests.js =====
// Accessibility Requests — attendees ask organizers to arrange access services
// for an event (a sign-language interpreter, live captioning, assistive seating,
// a guide, or anything described in a note). Requests are owner-private: an
// attendee only ever sees their own, while organizers of the event get a manage
// view of every request so they can act on them. Filing a request requires being
// an EventMembership member of the event (no cross-event manipulation). Organizers
// advance a request through its lifecycle (requested → arranged/declined), and the
// author is notified so they know their accommodation is being handled.
import express from 'express';
import mongoose from 'mongoose';
import AccessRequest from '../models/AccessRequest.js';
import EventMembership from '../models/EventMembership.js';
import Session from '../models/Session.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

const KINDS = ['sign_interpreter', 'captioning', 'assistive_seating', 'guide', 'other'];
const STATUSES = ['requested', 'arranged', 'declined'];

// Shape a request for the client, keyed by `id`. The session, when present, is
// resolved to its title so the card can name it without a second fetch.
const requestView = (r) => ({
  id: String(r._id),
  kind: r.kind,
  note: r.note || '',
  status: r.status,
  sessionId: r.session ? String(r.session._id || r.session) : null,
  sessionTitle: r.session && r.session.title ? r.session.title : null,
  createdAt: r.createdAt
});

// Is the signed-in user an organizer of this event?
const isOrganizer = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
};

// GET /?event=  — the signed-in user's own requests for an event, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const requests = await AccessRequest.find({ user: me, event })
    .sort({ createdAt: -1 })
    .populate('session', 'title');
  res.json(requests.map(requestView));
});

// POST /  {event, session, kind, note}  — file a request. Requires being a member
// of the event (prevents filing against events you have not joined).
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, session, kind, note } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may request access services for it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to request access services' });
  }

  // If a session is named, it must be a valid session belonging to this event.
  let sessionId = null;
  if (session) {
    if (!mongoose.isValidObjectId(session)) {
      return res.status(400).json({ message: 'Invalid session' });
    }
    const sess = await Session.findOne({ _id: session, event });
    if (!sess) return res.status(400).json({ message: 'Session not in this event' });
    sessionId = sess._id;
  }

  const safeKind = KINDS.includes(kind) ? kind : 'other';

  const request = await AccessRequest.create({
    user: me,
    event,
    session: sessionId,
    kind: safeKind,
    note: (note || '').trim(),
    status: 'requested'
  });
  await request.populate('session', 'title');
  res.json(requestView(request));
});

// GET /manage?event=  — every request for an event, newest first. Organizer only
// (gated via EventMembership role 'organizer'). Each request is annotated with
// the requester's name so organizers know who to coordinate with.
router.get('/manage', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!(await isOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Only organizers can view all requests' });
  }
  const requests = await AccessRequest.find({ event })
    .sort({ createdAt: -1 })
    .populate('session', 'title')
    .populate('user', 'name');
  res.json(
    requests.map((r) => ({
      ...requestView(r),
      requesterName: r.user && r.user.name ? r.user.name : 'Attendee'
    }))
  );
});

// PATCH /:id  {status}  — advance a request's status. Organizer only (gated via
// EventMembership role 'organizer'). The author is notified when an organizer
// moves their request forward so they know it's being handled.
router.patch('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid request' });
  }
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Valid status required' });
  }

  const request = await AccessRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ message: 'Request not found' });

  // Authorization: only organizers of this event may change status.
  if (!(await isOrganizer(req.user._id, request.event))) {
    return res.status(403).json({ message: 'Only organizers can update status' });
  }

  const changed = request.status !== status;
  request.status = status;
  await request.save();
  await request.populate('session', 'title');

  // Notify the requester when an organizer acts on their request (not when an
  // organizer triages their own).
  if (changed && String(request.user) !== me) {
    await createNotification(String(request.user), {
      eventId: String(request.event),
      title: `Your access request was ${status}`,
      body: request.note || '',
      category: 'logistics',
      sourceType: 'accessRequest',
      sourceId: String(request._id)
    });
  }

  res.json(requestView(request));
});

export default router;
