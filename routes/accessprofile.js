// ===== CONVENE BACKEND: routes/accessprofile.js =====
// Access Profile — an attendee's persistent personal accessibility profile for an
// event, distinct from per-session access requests. The profile is owner-private:
// a user can only read and write their own. GET returns the signed-in user's
// profile for an event, lazily creating a default if none exists yet, so the iOS
// form always has something to bind to. PUT saves the profile (owner only),
// upserting so the first save also materializes the document. Toggling the
// `sharePublicly` flag is how the attendee consents to organizers seeing it.
import express from 'express';
import mongoose from 'mongoose';
import AccessProfile from '../models/AccessProfile.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const SEATING = ['none', 'front', 'aisle', 'near-exit', 'wheelchair', 'quiet'];

// Shape a profile for the client, keyed by `id`.
const accessProfileView = (p) => ({
  id: String(p._id),
  mobility: !!p.mobility,
  vision: !!p.vision,
  hearing: !!p.hearing,
  cognitive: !!p.cognitive,
  preferredSeating: p.preferredSeating || 'none',
  notes: p.notes || '',
  sharePublicly: !!p.sharePublicly,
  updatedAt: p.updatedAt
});

// GET /?event=  — the signed-in user's profile for an event, creating a default
// (all-off, no seating preference, not shared) if they have none yet. Owner-only
// by construction: the query is always scoped to the signed-in user.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Find-or-create atomically so concurrent first reads can't race to two
  // documents (the unique (user, event) index also backs this up).
  const profile = await AccessProfile.findOneAndUpdate(
    { user: me, event },
    { $setOnInsert: { user: me, event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(accessProfileView(profile));
});

// PUT /  {event, mobility, vision, hearing, cognitive, preferredSeating, notes,
// sharePublicly}  — save the signed-in user's profile for an event. Owner only:
// the upsert is keyed on the signed-in user, so a caller can only ever write
// their own profile (no IDOR surface).
router.put('/', async (req, res) => {
  const me = req.user._id;
  const {
    event, mobility, vision, hearing, cognitive,
    preferredSeating, notes, sharePublicly
  } = req.body || {};

  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const safeSeating = SEATING.includes(preferredSeating) ? preferredSeating : 'none';
  const safeNotes = typeof notes === 'string' ? notes.trim().slice(0, 1000) : '';

  const updated = await AccessProfile.findOneAndUpdate(
    { user: me, event },
    {
      $set: {
        mobility: !!mobility,
        vision: !!vision,
        hearing: !!hearing,
        cognitive: !!cognitive,
        preferredSeating: safeSeating,
        notes: safeNotes,
        sharePublicly: !!sharePublicly
      },
      $setOnInsert: { user: me, event }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json(accessProfileView(updated));
});

export default router;
