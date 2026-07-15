// ===== CONVENE BACKEND: routes/travel.js =====
// Travel & Carpool — coordinate travel buddies and shared rides to/from the
// venue inside an event. Browse trips (each annotated with a joiner count,
// whether the signed-in user has joined, and the author's display name), post a
// new offer or request, and toggle joining a trip. Joining is a toggleable set,
// so it's idempotent per direction; for offers the seat count caps how many may
// join. When you join someone else's trip, the author is notified so they can
// line up the ride.
import express from 'express';
import mongoose from 'mongoose';
import TravelPost from '../models/TravelPost.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a travel post for the client, annotated for the signed-in user.
const travelView = (t, me) => ({
  id: String(t._id),
  kind: t.kind,
  mode: t.mode,
  origin: t.origin,
  destination: t.destination,
  time: t.time,
  seats: t.seats,
  note: t.note || '',
  authorName: t.author && t.author.name ? t.author.name : 'Attendee',
  mine: t.author && String(t.author._id || t.author) === me,
  joinerCount: (t.joiners || []).length,
  joined: (t.joiners || []).some((u) => String(u) === me),
  createdAt: t.createdAt
});

// GET /?event=  — an event's travel posts, soonest departure first, each with
// its joiner count, whether I've joined, and the author's name.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const posts = await TravelPost.find({ event })
    .sort({ time: 1 })
    .populate('author', 'name');
  res.json(posts.map((t) => travelView(t, me)));
});

// POST /  {event, kind, mode, origin, destination, time, seats, note}  — post a
// new trip. The author is implicitly part of their own trip, so they don't
// appear in the joiners set.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, kind, mode, origin, destination, time, seats, note } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!origin || !origin.trim()) return res.status(400).json({ message: 'Origin required' });
  if (!destination || !destination.trim()) return res.status(400).json({ message: 'Destination required' });
  if (!time) return res.status(400).json({ message: 'Departure time required' });
  const when = new Date(time);
  if (Number.isNaN(when.getTime())) return res.status(400).json({ message: 'Valid departure time required' });

  const post = await TravelPost.create({
    event,
    author: req.user._id,
    kind: kind === 'request' ? 'request' : 'offer',
    mode: ['car', 'taxi', 'transit', 'walk'].includes(mode) ? mode : 'car',
    origin: origin.trim(),
    destination: destination.trim(),
    time: when,
    seats: Number.isFinite(Number(seats)) ? Math.max(0, Math.min(12, Math.trunc(Number(seats)))) : 1,
    note: (note || '').trim(),
    joiners: []
  });

  res.json(travelView({ ...post.toObject(), author: req.user }, me));
});

// POST /:id/join  — toggle joining a trip (idempotent per direction). Authors
// can't join their own trip; for offers, joining respects the seat count. When a
// new joiner signs on, the author is notified.
router.post('/:id/join', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid trip' });
  }
  const post = await TravelPost.findById(req.params.id).populate('author', 'name');
  if (!post) return res.status(404).json({ message: 'Trip not found' });

  if (String(post.author._id || post.author) === me) {
    return res.status(400).json({ message: 'You posted this trip' });
  }

  const already = post.joiners.some((u) => String(u) === me);
  if (already) {
    post.joiners = post.joiners.filter((u) => String(u) !== me);
    await post.save();
  } else {
    // For offers, the seat count caps how many may join.
    if (post.kind === 'offer' && post.joiners.length >= post.seats) {
      return res.status(409).json({ message: 'This ride is full' });
    }
    post.joiners.push(req.user._id);
    await post.save();

    // Let the author know someone joined so they can coordinate the ride.
    await createNotification(post.author._id || post.author, {
      eventId: String(post.event),
      title: `${req.user.name || 'Someone'} joined your trip`,
      body: `${post.origin} → ${post.destination}`,
      category: 'community',
      sourceType: 'travelPost',
      sourceId: String(post._id)
    });
  }

  res.json(travelView(post, me));
});

export default router;
