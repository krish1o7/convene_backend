// ===== CONVENE BACKEND: routes/integrations.js =====
// The Integrations hub: a per-user list of external services (calendar, Slack,
// Zoom, scholar profile, CRM) the attendee can "connect". These are LOCAL STUBS
// — there is no real third-party OAuth; toggling simply flips a boolean we store
// so the UI can reflect a connected/disconnected state. On read we lazily create
// the default row for any provider the user doesn't have yet, so the client
// always sees the full set in a stable order.
import express from 'express';
import Integration, { INTEGRATION_PROVIDERS } from '../models/Integration.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an integration row for the client, keyed by `id`.
const integrationView = (row) => ({
  id: String(row._id),
  provider: row.provider,
  connected: !!row.connected,
  connectedAt: row.connectedAt || null
});

// GET /  — the signed-in user's integration rows, one per provider. Missing
// providers are created (disconnected) so the client always sees the full set,
// returned in the canonical provider order.
router.get('/', async (req, res) => {
  const me = req.user._id;

  // Lazily create any provider the user doesn't have a row for yet.
  const existing = await Integration.find({ user: me });
  const have = new Set(existing.map((r) => r.provider));
  const missing = INTEGRATION_PROVIDERS.filter((p) => !have.has(p));
  if (missing.length) {
    await Integration.insertMany(
      missing.map((provider) => ({ user: me, provider, connected: false, connectedAt: null }))
    );
  }

  const rows = await Integration.find({ user: me });
  const byProvider = new Map(rows.map((r) => [r.provider, r]));
  // Emit in canonical order so the UI list is stable across requests.
  const ordered = INTEGRATION_PROVIDERS.map((p) => byProvider.get(p)).filter(Boolean);
  res.json(ordered.map(integrationView));
});

// POST /:provider/toggle  — flip a provider's connected flag. Pure local stub:
// no OAuth, no network call. Creates the row on first touch.
router.post('/:provider/toggle', async (req, res) => {
  const me = req.user._id;
  const { provider } = req.params;
  if (!INTEGRATION_PROVIDERS.includes(provider)) {
    return res.status(400).json({ message: 'Unknown provider' });
  }

  let row = await Integration.findOne({ user: me, provider });
  if (!row) {
    row = await Integration.create({ user: me, provider, connected: false, connectedAt: null });
  }

  row.connected = !row.connected;
  row.connectedAt = row.connected ? new Date() : null;
  await row.save();

  res.json(integrationView(row));
});

export default router;
