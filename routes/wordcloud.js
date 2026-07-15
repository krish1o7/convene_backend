// ===== CONVENE BACKEND: routes/wordcloud.js =====
// Live Word Cloud — attendees submit a single word in response to a session's
// prompt, and the aggregated cloud shows each distinct word sized by how many
// people said it. The cloud is per (event, session): GET returns the chosen
// session (its title + a derived prompt) plus an aggregated, count-sorted list
// of words; POST upserts the signed-in user's one word for that session
// (re-submitting replaces it). Each person contributes exactly one word per
// session, so the counts are people, not raw submissions.
import express from 'express';
import mongoose from 'mongoose';
import WordCloudEntry from '../models/WordCloudEntry.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the client (the prompt the cloud is answering). A session
// can carry an explicit prompt; otherwise we derive a friendly default from its
// title so the screen always has something to ask.
const sessionView = (s) => ({
  id: String(s._id),
  title: s.title,
  prompt: (s.wordCloudPrompt && s.wordCloudPrompt.trim())
    ? s.wordCloudPrompt.trim()
    : `In one word, what comes to mind for "${s.title}"?`
});

// Is the signed-in user a member of this event? (Any write must come from a
// member of the resource's event — no cross-event manipulation.)
const isMember = async (userId, eventId) => {
  if (!eventId || !mongoose.isValidObjectId(eventId)) return false;
  const membership = await EventMembership.findOne({ user: userId, event: eventId });
  return !!membership;
};

// GET /?event=<id>&session=<opt>
// Returns { session, prompt, words } where words is the aggregated cloud
// [{ word, count }] sorted by count (ties broken alphabetically), plus `mine`
// — the signed-in user's current word for the session, if any. If no session is
// specified, picks the event's earliest session so the screen is never empty.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  let session = null;
  if (req.query.session && mongoose.isValidObjectId(req.query.session)) {
    session = await Session.findOne({ _id: req.query.session, event });
  }
  // Fallback: pick the event's earliest session so the cloud always has a
  // prompt to render for the demo's past-dated program.
  if (!session) {
    session = await Session.findOne({ event }).sort({ startTime: 1 });
  }
  if (!session) {
    return res.json({ session: null, prompt: null, words: [], mine: null });
  }

  const entries = await WordCloudEntry.find({ event, session: session._id });

  // Aggregate words → counts (already lowercased/trimmed at write time).
  const counts = new Map();
  let mine = null;
  for (const e of entries) {
    counts.set(e.word, (counts.get(e.word) || 0) + 1);
    if (String(e.user) === String(me)) mine = e.word;
  }

  const words = Array.from(counts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));

  const shaped = sessionView(session);
  res.json({ session: shaped, prompt: shaped.prompt, words, mine });
});

// GET /sessions?event=<id>  — the event's sessions, earliest first, so the
// client can let the attendee switch which session's cloud they're viewing.
router.get('/sessions', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const sessions = await Session.find({ event }).sort({ startTime: 1 });
  res.json(sessions.map(sessionView));
});

// POST /  {event, session, word}  — submit (or replace) your single word for a
// session. Members of the event only. The upsert on (session, user) is a single
// atomic findOneAndUpdate so re-submitting replaces the user's word in place
// without a read-then-write race.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, session, word } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  if (!word || !word.trim()) {
    return res.status(400).json({ message: 'Word required' });
  }

  // The word is one word — collapse to the first token so a stray phrase still
  // contributes a single cloud word.
  const normalized = word.trim().toLowerCase().split(/\s+/)[0].slice(0, 40);
  if (!normalized) return res.status(400).json({ message: 'Word required' });

  // Authorization: only members of this event may contribute, and the session
  // must belong to the event (no cross-event manipulation).
  const sessionDoc = await Session.findOne({ _id: session, event });
  if (!sessionDoc) return res.status(404).json({ message: 'Session not found' });
  if (!(await isMember(me, event))) {
    return res.status(403).json({ message: 'Join this event to contribute' });
  }

  // Atomic upsert of the user's single word for this session.
  await WordCloudEntry.findOneAndUpdate(
    { session, user: me },
    { $set: { word: normalized, event }, $setOnInsert: { user: me, session } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Re-aggregate and return the fresh cloud so the client can render immediately.
  const entries = await WordCloudEntry.find({ event, session });
  const counts = new Map();
  for (const e of entries) counts.set(e.word, (counts.get(e.word) || 0) + 1);
  const words = Array.from(counts.entries())
    .map(([w, count]) => ({ word: w, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));

  const shaped = sessionView(sessionDoc);
  res.json({ session: shaped, prompt: shaped.prompt, words, mine: normalized });
});

export default router;
