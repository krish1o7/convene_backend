// ===== CONVENE BACKEND: routes/posters.js =====
// Poster & demo browsing. Attendees list posters for an event (optionally drill
// into one); organizers add posters with a board number so the hall is navigable.
import express from 'express';
import Poster from '../models/Poster.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// List posters for an event. Sorted by board number then title so the hall reads
// in walking order. Optional ?tag= narrows to a single interest area.
router.get('/', async (req, res) => {
  const filter = {};
  if (req.query.event) filter.event = req.query.event;
  if (req.query.tag) filter.tags = req.query.tag;
  const posters = await Poster.find(filter).sort({ boardNumber: 1, title: 1 });
  res.json(posters);
});

// Poster detail.
router.get('/:id', async (req, res) => {
  const poster = await Poster.findById(req.params.id);
  if (!poster) return res.status(404).json({ message: 'Poster not found' });
  res.json(poster);
});

// (Organizer) Add a poster to the event's exhibition.
router.post('/', async (req, res) => {
  const { event, title, authors = [], abstract = '', boardNumber = '', tags = [], session } = req.body || {};
  if (!event || !title) return res.status(400).json({ message: 'event and title are required' });
  const poster = await Poster.create({ event, title, authors, abstract, boardNumber, tags, session });
  res.status(201).json(poster);
});

export default router;
