// ===== CONVENE BACKEND: routes/playlist.js =====
// Collaborative Playlist — a shared music queue for an event's socials.
// Attendees add songs (title + artist) and upvote the ones they want to hear;
// the list comes back ranked most-upvoted first (ties broken by newest). Each
// track is annotated for the signed-in user (its upvote count, whether they've
// voted, and whether they added it). Upvoting is a toggleable set, so it's
// idempotent per direction and counts each person exactly once. Adding and
// upvoting require event membership (the playlist is member-generated content);
// only the attendee who added a track may delete it.
import express from 'express';
import mongoose from 'mongoose';
import PlaylistTrack from '../models/PlaylistTrack.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a track for the client, annotated for the signed-in user.
const trackView = (t, me) => {
  const mine = String(t.addedBy && (t.addedBy._id || t.addedBy)) === me;
  return {
    id: String(t._id),
    title: t.title,
    artist: t.artist,
    addedByName: t.addedBy && t.addedBy.name ? t.addedBy.name : 'Attendee',
    upvoteCount: (t.upvotes || []).length,
    voted: (t.upvotes || []).some((u) => String(u) === me),
    isMine: mine,
    createdAt: t.createdAt
  };
};

// GET /?event=  — an event's playlist, most-upvoted first (ties broken by
// newest). Reads of member-generated content require event membership.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its playlist.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see the playlist' });
  }

  const tracks = await PlaylistTrack.find({ event })
    .sort({ createdAt: -1 })
    .populate('addedBy', 'name');

  const shaped = tracks
    .map((t) => trackView(t, me))
    .sort((a, b) =>
      b.upvoteCount - a.upvoteCount ||
      new Date(b.createdAt) - new Date(a.createdAt)
    );
  res.json(shaped);
});

// POST /  {event, title, artist}  — add a song. The adder auto-upvotes their own
// track so the card reflects their support.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, title, artist } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!title || !title.trim()) return res.status(400).json({ message: 'Song title required' });
  if (!artist || !artist.trim()) return res.status(400).json({ message: 'Artist required' });

  // Authorization: only attendees of the event may add to its playlist.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to add a song' });
  }

  const track = await PlaylistTrack.create({
    event,
    addedBy: req.user._id,
    title: title.trim(),
    artist: artist.trim(),
    upvotes: [req.user._id]
  });

  res.json(trackView({ ...track.toObject(), addedBy: req.user }, me));
});

// POST /:id/upvote  — toggle your upvote (idempotent per direction).
router.post('/:id/upvote', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid track' });
  }
  const track = await PlaylistTrack.findById(req.params.id);
  if (!track) return res.status(404).json({ message: 'Track not found' });

  // Authorization: only attendees of the track's event may upvote it.
  const member = await EventMembership.findOne({ user: req.user._id, event: track.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to vote on tracks' });
  }

  const already = track.upvotes.some((u) => String(u) === me);
  if (already) {
    track.upvotes = track.upvotes.filter((u) => String(u) !== me);
  } else {
    track.upvotes.push(req.user._id);
  }
  await track.save();
  await track.populate('addedBy', 'name');
  res.json(trackView(track, me));
});

// DELETE /:id  — remove a track. Adder only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid track' });
  }
  const track = await PlaylistTrack.findById(req.params.id);
  if (!track) return res.status(404).json({ message: 'Track not found' });

  // Authorization: only the attendee who added the track may delete it.
  if (String(track.addedBy) !== me) {
    return res.status(403).json({ message: 'Only the person who added this song can remove it' });
  }

  await track.deleteOne();
  res.json({ ok: true, id: String(track._id) });
});

export default router;
