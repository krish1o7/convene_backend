// ===== CONVENE BACKEND: routes/captions.js =====
// Live captions / running transcript for a session. Attendees poll a session's
// transcript (lines oldest-first, so the screen reads top-to-bottom like a
// chat), and the event's organizers/hosts append new lines as a talk proceeds.
// Appending is gated to organizers via EventMembership — only the people running
// the event may put words in a speaker's mouth. A small helper resolves an
// event's earliest session so the client can default to "the session happening
// first" without a separate schedule fetch.
import express from 'express';
import mongoose from 'mongoose';
import TranscriptLine from '../models/TranscriptLine.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a transcript line for the client, keyed by `id`.
const lineView = (l) => ({
  id: String(l._id),
  speaker: l.speaker || '',
  text: l.text,
  ts: l.ts
});

// GET /session?event=  — resolve the event's earliest session so the captions
// view has a sensible default to load without fetching the whole schedule.
router.get('/session', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const session = await Session.findOne({ event }).sort({ startTime: 1 });
  if (!session) return res.json(null);
  res.json({ id: String(session._id), title: session.title, startTime: session.startTime });
});

// GET /?session=  — a session's transcript, oldest first, each line keyed by id.
router.get('/', async (req, res) => {
  const { session } = req.query;
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  const lines = await TranscriptLine.find({ session }).sort({ ts: 1 });
  res.json(lines.map(lineView));
});

// POST /  {session, event, speaker, text}  — append a line to a session's
// transcript. Restricted to event organizers/hosts: only they (or an automatic
// captioner acting for them) should be writing the official transcript.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { session, event, speaker, text } = req.body || {};
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Line text required' });

  // Authorization: only organizers of this event may append to the transcript.
  const membership = await EventMembership.findOne({ user: me, event });
  if (!membership || membership.role !== 'organizer') {
    return res.status(403).json({ message: 'Only organizers can post captions' });
  }

  // Guard against captioning a session that doesn't belong to this event.
  const sess = await Session.findById(session);
  if (!sess) return res.status(404).json({ message: 'Session not found' });
  if (String(sess.event) !== String(event)) {
    return res.status(400).json({ message: 'Session does not belong to event' });
  }

  const line = await TranscriptLine.create({
    session,
    event,
    speaker: (speaker || '').trim(),
    text: text.trim()
  });
  res.json(lineView(line));
});

export default router;
