// ===== CONVENE BACKEND: routes/carbonoffset.js =====
// Carbon Offset — attendees pledge to symbolically offset their conference
// footprint by backing one of the event's curated offset projects (forestry,
// renewable energy, or community programmes). No real payment is taken; the flow
// is illustrative. GET returns the event's project catalogue (each projected and
// keyed by `id`), the signed-in user's current pledge if any, and the community
// total tonnes pledged across the event. POST upserts the user's single pledge
// for the event (one pledge per user per event), and is gated on EventMembership
// so only attendees of the event can pledge.
import express from 'express';
import mongoose from 'mongoose';
import OffsetProject from '../models/OffsetProject.js';
import OffsetPledge from '../models/OffsetPledge.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an offset project for the client, keyed by `id`.
const offsetProjectView = (p) => ({
  id: String(p._id),
  name: p.name,
  kind: p.kind,
  pricePerTonneLabel: p.pricePerTonneLabel || '',
  description: p.description || '',
  createdAt: p.createdAt
});

// Shape the signed-in user's pledge for the client, keyed by `id`. The chosen
// project is returned by id so the client can match it against the catalogue.
const offsetPledgeView = (pl) => ({
  id: String(pl._id),
  project: String(pl.project),
  tonnes: pl.tonnes,
  createdAt: pl.createdAt,
  updatedAt: pl.updatedAt
});

// GET /?event=  — the event's offset catalogue, the signed-in user's pledge (if
// any), and the community total tonnes pledged across the event.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: reading the catalogue + community total is member-generated
  // content scoped to the event, so require EventMembership to view it.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view carbon offsets' });
  }

  const projects = await OffsetProject.find({ event }).sort({ createdAt: -1 });
  const myPledge = await OffsetPledge.findOne({ user: me, event });

  // Community total tonnes pledged across the whole event, summed server-side.
  const agg = await OffsetPledge.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(String(event)) } },
    { $group: { _id: null, total: { $sum: '$tonnes' } } }
  ]);
  const totalTonnes = agg.length ? agg[0].total : 0;

  res.json({
    projects: projects.map(offsetProjectView),
    pledge: myPledge ? offsetPledgeView(myPledge) : null,
    totalTonnes
  });
});

// POST /pledge  {project, tonnes}  — upsert the signed-in user's single pledge
// for the event. Requires EventMembership (only attendees may pledge). The
// project must belong to the same event as the user's membership, so a pledge
// can't be aimed at another event's project.
router.post('/pledge', async (req, res) => {
  const me = req.user._id;
  const { project, tonnes } = req.body || {};
  if (!project || !mongoose.isValidObjectId(project)) {
    return res.status(400).json({ message: 'Valid project required' });
  }

  const n = Number(tonnes);
  if (!Number.isFinite(n) || n < 0) {
    return res.status(400).json({ message: 'Valid tonnes required' });
  }
  const safeTonnes = Math.min(n, 1000);

  const chosen = await OffsetProject.findById(project);
  if (!chosen) return res.status(404).json({ message: 'Project not found' });

  // Authorization: only attendees of the project's event may pledge to it.
  const member = await EventMembership.findOne({ user: me, event: chosen.event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to pledge an offset' });
  }

  // Upsert the user's single pledge for this event (one per user per event,
  // enforced by the unique index). Re-pledging swaps the project and tonnes.
  const pledge = await OffsetPledge.findOneAndUpdate(
    { user: me, event: chosen.event },
    { $set: { project: chosen._id, tonnes: safeTonnes } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // Recompute the community total so the client can show the updated figure
  // without a second round-trip.
  const agg = await OffsetPledge.aggregate([
    { $match: { event: chosen.event } },
    { $group: { _id: null, total: { $sum: '$tonnes' } } }
  ]);
  const totalTonnes = agg.length ? agg[0].total : 0;

  res.json({ pledge: offsetPledgeView(pledge), totalTonnes });
});

export default router;
