// ===== CONVENE BACKEND: routes/privacy.js =====
// The attendee's privacy & consent controls. Two endpoints only:
//   GET  /me  — my settings, lazily creating a defaults row if absent so the
//               client always has a complete object to bind toggles to.
//   PUT  /me  — patch any subset of the four consent fields.
// Everything here is scoped to the authenticated user; there is no way to read
// or mutate anyone else's settings.
import express from 'express';
import PrivacySettings from '../models/PrivacySettings.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The only fields a client is permitted to change. Anything else in the body
// is ignored — this whitelist is the contract.
const EDITABLE = ['discoverable', 'shareEmailWithSponsors', 'allowMessages', 'analyticsConsent'];

// Fetch-or-create so the very first read returns a usable defaults document.
async function getOrCreate(userId) {
  let settings = await PrivacySettings.findOne({ user: userId });
  if (!settings) settings = await PrivacySettings.create({ user: userId });
  return settings;
}

// GET /me — my privacy settings (created with conservative defaults if new).
router.get('/me', async (req, res) => {
  try {
    const settings = await getOrCreate(req.user._id);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ message: 'Could not load privacy settings' });
  }
});

// PUT /me { partial fields } — patch a subset of the consent toggles.
router.put('/me', async (req, res) => {
  try {
    const settings = await getOrCreate(req.user._id);
    const body = req.body || {};

    // Apply only whitelisted, present, boolean-coerced fields.
    for (const key of EDITABLE) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        settings[key] = Boolean(body[key]);
      }
    }

    await settings.save();
    res.json(settings);
  } catch (err) {
    res.status(500).json({ message: 'Could not update privacy settings' });
  }
});

export default router;
