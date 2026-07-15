// ===== CONVENE BACKEND: routes/accessibility.js =====
// The accessibility preferences API. Every attendee gets a profile the first
// time they open the screen (defaults if absent), and can patch any subset of
// fields. We whitelist + validate every incoming field so a malformed client
// can never write an unsupported text scale or a non-boolean toggle.
import express from 'express';
import AccessibilityPrefs from '../models/AccessibilityPrefs.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const TEXT_SCALES = ['default', 'large', 'xlarge'];
const BOOL_FIELDS = ['highContrast', 'reduceMotion', 'captionsDefault'];

// Shape returned to the client. Hides Mongo internals behind a stable contract.
function serialize(doc) {
  return {
    _id: doc._id,
    textScale: doc.textScale,
    highContrast: doc.highContrast,
    reduceMotion: doc.reduceMotion,
    captionsDefault: doc.captionsDefault
  };
}

// Fetch (or lazily create) my accessibility profile.
// A first-time reader gets a real document with conservative defaults, so the
// client always has a concrete object to bind its form to.
router.get('/me', async (req, res) => {
  let prefs = await AccessibilityPrefs.findOne({ user: req.user._id });
  if (!prefs) {
    prefs = await AccessibilityPrefs.create({ user: req.user._id });
  }
  res.json(serialize(prefs));
});

// Patch any subset of preferences. Unknown keys are ignored; invalid values
// are rejected with a clear message rather than silently coerced.
router.put('/me', async (req, res) => {
  const update = {};

  if (req.body.textScale !== undefined) {
    if (!TEXT_SCALES.includes(req.body.textScale)) {
      return res.status(400).json({ message: 'Invalid textScale' });
    }
    update.textScale = req.body.textScale;
  }

  for (const field of BOOL_FIELDS) {
    if (req.body[field] !== undefined) {
      if (typeof req.body[field] !== 'boolean') {
        return res.status(400).json({ message: `${field} must be a boolean` });
      }
      update[field] = req.body[field];
    }
  }

  const prefs = await AccessibilityPrefs.findOneAndUpdate(
    { user: req.user._id },
    { $set: update },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(serialize(prefs));
});

export default router;
