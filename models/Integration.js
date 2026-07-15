// ===== CONVENE BACKEND: models/Integration.js =====
// A user's connection to an external service (calendar, Slack, Zoom, scholar
// profile, CRM). This is a LOCAL STUB only — there is no real OAuth handshake;
// we just remember a boolean "connected" flag per provider so the app can show a
// Connect/Disconnect toggle. One row per (user, provider); we lazily create the
// default set on first read so the client always sees every provider.
import mongoose from 'mongoose';

// The providers we surface in the Integrations hub. Kept as an enum so a typo on
// the toggle route can't create a junk row.
export const INTEGRATION_PROVIDERS = ['calendar', 'slack', 'zoom', 'scholar', 'crm'];

const IntegrationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Which external service this row represents.
    provider: { type: String, enum: INTEGRATION_PROVIDERS, required: true },
    // Whether the user has (locally) "connected" this provider.
    connected: { type: Boolean, default: false },
    // When it was last flipped on; cleared when disconnected.
    connectedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// One row per user+provider; the primary read path is "all of my integrations".
IntegrationSchema.index({ user: 1, provider: 1 }, { unique: true });

export default mongoose.model('Integration', IntegrationSchema);
