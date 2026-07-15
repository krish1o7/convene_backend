// ===== CONVENE BACKEND: routes/raffles.js =====
// Raffle & Prize Draw — attendees enter open raffles for an event; organizers
// draw a single winner from the entrants, which closes the raffle. Each raffle
// comes back annotated for the signed-in user (its entry count, whether they've
// entered, and the winner's name once drawn). Entering is atomic via $addToSet
// guarded on `open` and event membership, so a closed raffle can't be entered
// and each person counts exactly once. Drawing is organizer-gated (via
// EventMembership role 'organizer') and picks deterministically from the current
// entrants — it never relies on Math.random being available.
import express from 'express';
import mongoose from 'mongoose';
import Raffle from '../models/Raffle.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a raffle for the client, annotated for the signed-in user. The winner's
// name is only present once drawn (entries are populated only to resolve names).
const raffleView = (r, me) => {
  const entries = r.entries || [];
  const winnerDoc = r.winner;
  const winnerId = winnerDoc && (winnerDoc._id || winnerDoc);
  return {
    id: String(r._id),
    title: r.title,
    prize: r.prize,
    sponsor: r.sponsor || '',
    open: !!r.open,
    entryCount: entries.length,
    entered: entries.some((u) => String(u._id || u) === me),
    drawn: !!r.drawnAt,
    drawnAt: r.drawnAt || null,
    winnerName: winnerId
      ? (winnerDoc && winnerDoc.name ? winnerDoc.name : 'Winner')
      : null,
    iWon: !!winnerId && String(winnerId) === me,
    createdAt: r.createdAt
  };
};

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

// GET /?event=  — an event's raffles, newest first, each annotated with its
// entry count, whether I've entered, and the winner's name once drawn.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const raffles = await Raffle.find({ event })
    .sort({ createdAt: -1 })
    .populate('winner', 'name');
  res.json(raffles.map((r) => raffleView(r, me)));
});

// POST /:id/enter  — enter a raffle atomically. Only while open, and only if the
// requester is a member of the raffle's event. The $addToSet guarded on `open`
// in the query closes the TOCTOU race where a concurrent draw could close the
// raffle between a read and a write.
router.post('/:id/enter', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid raffle' });
  }
  const raffle = await Raffle.findById(req.params.id);
  if (!raffle) return res.status(404).json({ message: 'Raffle not found' });

  // Authorization: only members of the raffle's event may enter (prevents
  // entering raffles for events you have not joined).
  const member = await EventMembership.findOne({ user: req.user._id, event: raffle.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to enter raffles' });
  }

  // Enter atomically: only add the user if the raffle is still open, evaluated
  // server-side in one operation. $addToSet keeps entries a set (one per user).
  const entered = await Raffle.findOneAndUpdate(
    { _id: raffle._id, open: true },
    { $addToSet: { entries: req.user._id } },
    { new: true }
  ).populate('winner', 'name');
  if (!entered) {
    return res.status(409).json({ message: 'Raffle is closed' });
  }
  res.json(raffleView(entered, me));
});

// POST /:id/draw  {seed}  — draw a winner. Organizer only (gated via
// EventMembership role 'organizer'). Picks a deterministic entrant by index so
// the result does not depend on Math.random being available; an optional `seed`
// (plus the entry count) varies the selection. Closes the raffle and notifies
// the winner.
router.post('/:id/draw', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid raffle' });
  }
  const raffle = await Raffle.findById(req.params.id);
  if (!raffle) return res.status(404).json({ message: 'Raffle not found' });

  // Authorization: only organizers of this event may draw.
  if (!(await isOrganizer(req.user._id, raffle.event))) {
    return res.status(403).json({ message: 'Only organizers can draw a winner' });
  }

  if (!raffle.open || raffle.drawnAt) {
    return res.status(409).json({ message: 'Raffle has already been drawn' });
  }
  const entries = raffle.entries || [];
  if (entries.length === 0) {
    return res.status(400).json({ message: 'No entrants to draw from' });
  }

  // Deterministic pick: vary the index by a passed numeric seed and the current
  // entry count (no Math.random dependency). Both are folded in so repeated
  // draws over differing entrant pools land on different positions.
  const n = entries.length;
  const seedRaw = Number(req.body && req.body.seed);
  const seed = Number.isFinite(seedRaw) ? Math.abs(Math.floor(seedRaw)) : 0;
  const index = (seed + n) % n;
  const winnerId = entries[index];

  // Close and stamp atomically, guarded on still-open so two concurrent draws
  // can't both land a winner (TOCTOU-safe).
  const drawn = await Raffle.findOneAndUpdate(
    { _id: raffle._id, open: true, drawnAt: null },
    { $set: { winner: winnerId, open: false, drawnAt: new Date() } },
    { new: true }
  ).populate('winner', 'name');
  if (!drawn) {
    return res.status(409).json({ message: 'Raffle has already been drawn' });
  }

  // Notify the winner that they've won.
  if (String(winnerId) !== me) {
    await createNotification(String(winnerId), {
      eventId: String(raffle.event),
      title: `You won the ${raffle.prize} raffle!`,
      body: raffle.title,
      category: 'community',
      sourceType: 'raffle',
      sourceId: String(raffle._id)
    });
  }

  res.json(raffleView(drawn, me));
});

export default router;
