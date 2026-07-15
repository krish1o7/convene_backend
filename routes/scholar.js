// ===== CONVENE BACKEND: routes/scholar.js =====
// The attendee's academic-identity surface. Three endpoints, all scoped to the
// authenticated user:
//   GET  /me      — my scholar profile (empty defaults if I have none yet).
//   PUT  /me      — replace my orcid / scholarUrl / hIndex / citations / papers.
//   POST /import  — MOCK ORCID importer: records the supplied orcid and returns
//                   my current profile. Real ORCID API enrichment is future work;
//                   this exists so the import flow can be wired up end to end.
// There is no way to read or mutate another user's profile.
import express from 'express';
import ScholarProfile from '../models/ScholarProfile.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Fetch-or-create so the first read returns a usable empty document the client
// can bind its fields to.
async function getOrCreate(userId) {
  let profile = await ScholarProfile.findOne({ user: userId });
  if (!profile) profile = await ScholarProfile.create({ user: userId });
  return profile;
}

// Coerce an arbitrary papers payload into clean { title, year, venue } rows.
// Anything malformed is dropped rather than rejected so a stray entry never
// fails the whole save.
function sanitizePapers(input) {
  if (!Array.isArray(input)) return [];
  return input
    .map((p) => p || {})
    .map((p) => ({
      title: typeof p.title === 'string' ? p.title.trim() : '',
      year: Number.isFinite(Number(p.year)) && Number(p.year) > 0 ? Number(p.year) : null,
      venue: typeof p.venue === 'string' ? p.venue.trim() : ''
    }))
    // Keep only rows that carry at least a title.
    .filter((p) => p.title.length > 0);
}

// GET /me — my scholar profile (created empty if new).
router.get('/me', async (req, res) => {
  try {
    const profile = await getOrCreate(req.user._id);
    res.json(profile);
  } catch (err) {
    res.status(500).json({ message: 'Could not load scholar profile' });
  }
});

// PUT /me { orcid, scholarUrl, hIndex, citations, papers } — replace my profile.
router.put('/me', async (req, res) => {
  try {
    const profile = await getOrCreate(req.user._id);
    const body = req.body || {};

    if (typeof body.orcid === 'string') profile.orcid = body.orcid.trim();
    if (typeof body.scholarUrl === 'string') profile.scholarUrl = body.scholarUrl.trim();

    if (body.hIndex !== undefined) {
      const h = Number(body.hIndex);
      profile.hIndex = Number.isFinite(h) && h >= 0 ? h : 0;
    }
    if (body.citations !== undefined) {
      const c = Number(body.citations);
      profile.citations = Number.isFinite(c) && c >= 0 ? c : 0;
    }
    if (body.papers !== undefined) profile.papers = sanitizePapers(body.papers);

    await profile.save();
    res.json(profile);
  } catch (err) {
    res.status(500).json({ message: 'Could not update scholar profile' });
  }
});

// POST /import { orcid } — MOCK importer. Stores the iD and returns the current
// profile. A real implementation would call the ORCID public API to backfill
// hIndex / citations / papers; that is intentionally out of scope here.
router.post('/import', async (req, res) => {
  try {
    const profile = await getOrCreate(req.user._id);
    const orcid = typeof req.body?.orcid === 'string' ? req.body.orcid.trim() : '';
    if (orcid) profile.orcid = orcid;
    await profile.save();
    res.json(profile);
  } catch (err) {
    res.status(500).json({ message: 'Could not import from ORCID' });
  }
});

export default router;
