// ===== CONVENE BACKEND: routes/needs.js =====
// Dietary & access-needs API. Every attendee owns one profile per event:
//   GET  /me?event=        — my needs for an event (empty defaults if none yet).
//   PUT  /me               — replace my needs for an event { event, dietary,
//                            accessibility, notes }.
//   GET  /summary?event=   — organizer-only aggregate: how many attendees
//                            requested each dietary / accessibility tag.
//
// We whitelist every dietary and accessibility tag so a malformed client can
// never write an unsupported value, and so the organizer summary only ever
// reports over a known, plannable set of categories.
import express from 'express';
import AttendeeNeeds from '../models/AttendeeNeeds.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The two controlled vocabularies. Keep these in lockstep with the iOS chips.
const DIETARY_TAGS = [
  'Vegetarian',
  'Vegan',
  'Halal',
  'Kosher',
  'Gluten-free',
  'Nut allergy',
  'Dairy-free'
];

const ACCESSIBILITY_TAGS = [
  'Wheelchair access',
  'Captions',
  'Sign language',
  'Large print',
  'Quiet space'
];

// Is this user an organizer of the given event? The summary is gated on the
// EventMembership role, so organizing one event never reveals another's data.
async function isOrganizer(userId, eventId) {
  if (!eventId) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
}

// Keep only recognized tags, de-duplicated, in the canonical whitelist order.
function sanitizeTags(input, whitelist) {
  if (!Array.isArray(input)) return [];
  const requested = new Set(input);
  return whitelist.filter((tag) => requested.has(tag));
}

// Stable client contract. Projected object → serializes as `id`, not `_id`.
function serialize(doc, eventId) {
  return {
    id: doc ? String(doc._id) : null,
    event: String(eventId),
    dietary: doc ? doc.dietary : [],
    accessibility: doc ? doc.accessibility : [],
    notes: doc ? doc.notes : ''
  };
}

// GET /me?event=  — my needs for one event, or empty defaults if I haven't set
// any yet. We never lazily persist on read; an empty profile is a valid answer.
router.get('/me', async (req, res) => {
  const event = req.query.event;
  if (!event) return res.status(400).json({ message: 'event is required' });

  const doc = await AttendeeNeeds.findOne({ user: req.user._id, event });
  res.json(serialize(doc, event));
});

// PUT /me { event, dietary, accessibility, notes }
// Replace my needs for an event. Unknown tags are dropped; notes are trimmed
// and length-capped by the schema. Upserts so the first save creates the doc.
router.put('/me', async (req, res) => {
  const { event, dietary, accessibility, notes } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });

  if (notes !== undefined && typeof notes !== 'string') {
    return res.status(400).json({ message: 'notes must be a string' });
  }

  const update = {
    dietary: sanitizeTags(dietary, DIETARY_TAGS),
    accessibility: sanitizeTags(accessibility, ACCESSIBILITY_TAGS),
    notes: typeof notes === 'string' ? notes : ''
  };

  const doc = await AttendeeNeeds.findOneAndUpdate(
    { user: req.user._id, event },
    { $set: update },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(serialize(doc, event));
});

// GET /summary?event=  — organizer-only counts of each dietary / accessibility
// tag across all attendees of the event. Returns one entry per whitelist tag
// (including zeros) so the organizer sees the full catering/access picture, not
// just the tags that happen to have been chosen.
router.get('/summary', async (req, res) => {
  const event = req.query.event;
  if (!event) return res.status(400).json({ message: 'event is required' });

  if (!(await isOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Organizer access required' });
  }

  const docs = await AttendeeNeeds.find({ event }).select('dietary accessibility').lean();

  const dietaryCounts = Object.fromEntries(DIETARY_TAGS.map((t) => [t, 0]));
  const accessibilityCounts = Object.fromEntries(ACCESSIBILITY_TAGS.map((t) => [t, 0]));

  for (const d of docs) {
    for (const tag of d.dietary || []) {
      if (tag in dietaryCounts) dietaryCounts[tag] += 1;
    }
    for (const tag of d.accessibility || []) {
      if (tag in accessibilityCounts) accessibilityCounts[tag] += 1;
    }
  }

  res.json({
    event: String(event),
    respondents: docs.length,
    dietary: DIETARY_TAGS.map((tag) => ({ tag, count: dietaryCounts[tag] })),
    accessibility: ACCESSIBILITY_TAGS.map((tag) => ({ tag, count: accessibilityCounts[tag] }))
  });
});

export default router;
