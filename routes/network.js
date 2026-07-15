// ===== CONVENE BACKEND: routes/network.js =====
// Reciprocity-first networking. The verified failure is non-reciprocity, so this
// is built around responses: mutual-interest auto-accept, a pending-requests
// surface to nudge, and stats that measure answer rate.
import express from 'express';
import User from '../models/User.js';
import Connection from '../models/Connection.js';
import Meeting from '../models/Meeting.js';
import { createNotification } from '../services/notify.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const personOf = (u) => ({
  id: String(u._id),
  name: u.name,
  headline: u.headline || '',
  affiliation: u.affiliation || '',
  interests: u.interests || []
});

// Directory of other attendees, each annotated with my connection status.
router.get('/attendees', async (req, res) => {
  const me = String(req.user._id);
  const users = await User.find({ _id: { $ne: req.user._id } }).limit(500);
  const conns = await Connection.find({ $or: [{ requester: me }, { recipient: me }] });
  const statusByUser = new Map();
  for (const c of conns) {
    const other = String(c.requester) === me ? String(c.recipient) : String(c.requester);
    statusByUser.set(other, {
      status: c.status,
      direction: String(c.requester) === me ? 'outgoing' : 'incoming',
      connectionId: String(c._id)
    });
  }
  res.json(users.map((u) => ({ ...personOf(u), connection: statusByUser.get(String(u._id)) || null })));
});

// Send a connection request. If the other person already requested me, it is a
// mutual match and we auto-accept both sides.
router.post('/connections', async (req, res) => {
  const me = String(req.user._id);
  const { recipientId, event = null } = req.body || {};
  if (!recipientId || recipientId === me) return res.status(400).json({ message: 'Invalid recipient' });

  const existing = await Connection.findOne({ requester: me, recipient: recipientId });
  if (existing) return res.json(existing);

  // Mutual interest: they already requested me. Accept the existing request
  // rather than creating a second row, so the pair has exactly one connection.
  const reverse = await Connection.findOne({ requester: recipientId, recipient: me, status: 'pending' });
  if (reverse) {
    reverse.status = 'accepted';
    reverse.respondedAt = new Date();
    await reverse.save();
    await createNotification(recipientId, { eventId: event, title: `${req.user.name} connected with you`, category: 'networking', sourceType: 'connection', sourceId: String(reverse._id) });
    return res.json(reverse);
  }

  const conn = await Connection.create({ event, requester: me, recipient: recipientId, status: 'pending' });
  await createNotification(recipientId, {
    eventId: event,
    title: `${req.user.name} wants to connect`,
    body: req.user.headline || '',
    category: 'networking',
    sourceType: 'connection',
    sourceId: String(conn._id)
  });
  res.json(conn);
});

// Accept or decline an incoming request.
router.post('/connections/:id/respond', async (req, res) => {
  const me = String(req.user._id);
  const { status } = req.body || {};
  if (!['accepted', 'declined'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  const conn = await Connection.findOne({ _id: req.params.id, recipient: me });
  if (!conn) return res.status(404).json({ message: 'Request not found' });
  conn.status = status;
  conn.respondedAt = new Date();
  await conn.save();
  if (status === 'accepted') {
    await createNotification(conn.requester, { eventId: conn.event, title: `${req.user.name} accepted your request`, category: 'networking', sourceType: 'connection', sourceId: String(conn._id) });
  }
  res.json(conn);
});

// Incoming pending requests — the nudge surface.
router.get('/requests', async (req, res) => {
  const requests = await Connection.find({ recipient: req.user._id, status: 'pending' }).populate('requester');
  res.json(requests.map((c) => ({ connectionId: String(c._id), from: personOf(c.requester), createdAt: c.createdAt })));
});

// My accepted connections.
router.get('/connections', async (req, res) => {
  const me = String(req.user._id);
  const conns = await Connection.find({ status: 'accepted', $or: [{ requester: me }, { recipient: me }] })
    .populate('requester').populate('recipient');
  const seen = new Set();
  const result = [];
  for (const c of conns) {
    const other = String(c.requester._id) === me ? c.recipient : c.requester;
    if (seen.has(String(other._id))) continue; // dedupe by person
    seen.add(String(other._id));
    result.push({ connectionId: String(c._id), person: personOf(other) });
  }
  res.json(result);
});

// Reciprocity stats: how many of my sent requests got answered.
router.get('/stats', async (req, res) => {
  const me = String(req.user._id);
  const sent = await Connection.find({ requester: me });
  const answered = sent.filter((c) => c.status !== 'pending').length;
  const accepted = sent.filter((c) => c.status === 'accepted').length;
  const incomingPending = await Connection.countDocuments({ recipient: me, status: 'pending' });
  res.json({
    sent: sent.length,
    answered,
    accepted,
    responseRate: sent.length ? Math.round((answered / sent.length) * 100) : 0,
    pendingForYou: incomingPending
  });
});

// CSV export of accepted connections (Swapcard's weak spot).
router.get('/export', async (req, res) => {
  const me = String(req.user._id);
  const conns = await Connection.find({ status: 'accepted', $or: [{ requester: me }, { recipient: me }] })
    .populate('requester').populate('recipient');
  const rows = ['name,headline,affiliation,interests'];
  for (const c of conns) {
    const other = String(c.requester._id) === me ? c.recipient : c.requester;
    const cells = [other.name, other.headline || '', other.affiliation || '', (other.interests || []).join(' ')]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`);
    rows.push(cells.join(','));
  }
  res.setHeader('Content-Type', 'text/csv');
  res.send(rows.join('\n'));
});

// Meetings: request, respond, list.
router.post('/meetings', async (req, res) => {
  const { inviteeId, event = null, slotTime, locationText = '' } = req.body || {};
  if (!inviteeId) return res.status(400).json({ message: 'invitee required' });
  const meeting = await Meeting.create({ event, organizer: req.user._id, invitee: inviteeId, slotTime, locationText });
  await createNotification(inviteeId, { eventId: event, title: `${req.user.name} requested a meeting`, body: locationText, category: 'networking', sourceType: 'meeting', sourceId: String(meeting._id) });
  res.json(meeting);
});

router.post('/meetings/:id/respond', async (req, res) => {
  const { status } = req.body || {};
  if (!['accepted', 'declined', 'completed', 'no_show'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  const meeting = await Meeting.findOne({ _id: req.params.id, $or: [{ invitee: req.user._id }, { organizer: req.user._id }] });
  if (!meeting) return res.status(404).json({ message: 'Meeting not found' });
  meeting.status = status;
  meeting.respondedAt = new Date();
  await meeting.save();
  res.json(meeting);
});

router.get('/meetings', async (req, res) => {
  const me = req.user._id;
  const meetings = await Meeting.find({ $or: [{ organizer: me }, { invitee: me }] })
    .populate('organizer').populate('invitee').sort({ slotTime: 1 });
  res.json(meetings.map((m) => ({
    id: String(m._id),
    organizer: personOf(m.organizer),
    invitee: personOf(m.invitee),
    slotTime: m.slotTime,
    locationText: m.locationText,
    status: m.status
  })));
});

export default router;
