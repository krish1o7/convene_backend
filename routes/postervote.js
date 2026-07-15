// ===== CONVENE BACKEND: routes/postervote.js =====
// Poster Voting — people's-choice voting for the best poster/demo in an event,
// distinct from the structured talks Award Voting. Each attendee gets exactly one
// vote per event for their favourite poster and may switch it freely. Listing an
// event's posters returns each one annotated with its live vote count and whether
// it's the signed-in user's current pick; voting sets (or replaces) the user's
// single vote for the event in one atomic upsert. Only members of the event may
// vote (no cross-event ballot stuffing), and the one-vote-per-event invariant is
// enforced by a unique index so a switch can never leave two votes behind.
import express from 'express';
import mongoose from 'mongoose';
import Poster from '../models/Poster.js';
import PosterVote from '../models/PosterVote.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a poster for the client, annotated for the signed-in user with its live
// vote count and whether this is the user's current pick.
const posterView = (p, count, mine) => ({
  id: String(p._id),
  title: p.title,
  authors: p.authors || [],
  presenter: (p.authors && p.authors.length) ? p.authors.join(', ') : 'Presenter',
  boardNumber: p.boardNumber || '',
  voteCount: count,
  votedByMe: mine
});

// GET /?event=  — an event's posters with live vote tallies, most-voted first
// (ties broken by title), plus which one (if any) is the signed-in user's pick.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const posters = await Poster.find({ event }).lean();

  // Tally votes for this event in one grouped pass, keyed by poster id.
  const tallies = await PosterVote.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(event) } },
    { $group: { _id: '$poster', count: { $sum: 1 } } }
  ]);
  const countByPoster = new Map(tallies.map((t) => [String(t._id), t.count]));

  // The signed-in user's single current vote for this event (if any).
  const myVote = await PosterVote.findOne({ event, user: req.user._id });
  const myPoster = myVote ? String(myVote.poster) : null;

  const shaped = posters
    .map((p) => posterView(p, countByPoster.get(String(p._id)) || 0, String(p._id) === myPoster))
    .sort((a, b) => b.voteCount - a.voteCount || a.title.localeCompare(b.title));

  res.json(shaped);
});

// POST /:posterId/vote  — set the signed-in user's single vote for the event to
// this poster, replacing any prior vote. Requires membership of the poster's
// event. The replace is an atomic upsert on the unique {event, user} key, so a
// user can never end up with two votes in the same event even under concurrency.
router.post('/:posterId/vote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.posterId)) {
    return res.status(400).json({ message: 'Invalid poster' });
  }

  const poster = await Poster.findById(req.params.posterId);
  if (!poster) return res.status(404).json({ message: 'Poster not found' });

  // Authorization: only members of the poster's event may vote (prevents
  // cross-event ballot stuffing).
  const member = await EventMembership.findOne({ user: req.user._id, event: poster.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on posters' });
  }

  // Set or switch the user's single vote for this event atomically: the unique
  // {event, user} index makes this upsert the row's single source of truth, so
  // there's no read-then-write window where a second vote could slip in.
  await PosterVote.findOneAndUpdate(
    { event: poster.event, user: req.user._id },
    { $set: { poster: poster._id } },
    { upsert: true, new: true }
  );

  // Recompute the live tally for this event and return the same projection as
  // the list route so the client can refresh in place.
  const tallies = await PosterVote.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(poster.event)) } },
    { $group: { _id: '$poster', count: { $sum: 1 } } }
  ]);
  const countByPoster = new Map(tallies.map((t) => [String(t._id), t.count]));

  const posters = await Poster.find({ event: poster.event }).lean();
  const myPoster = String(poster._id);
  const shaped = posters
    .map((p) => posterView(p, countByPoster.get(String(p._id)) || 0, String(p._id) === myPoster))
    .sort((a, b) => b.voteCount - a.voteCount || a.title.localeCompare(b.title));

  res.json(shaped);
});

export default router;
