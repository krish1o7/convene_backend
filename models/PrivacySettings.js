// ===== CONVENE BACKEND: models/PrivacySettings.js =====
// Convene's consent-first ethos lives here. One row per user (account-wide, not
// per-event): the attendee owns these switches and nothing about them is shared
// or surfaced unless they have explicitly opted in. Defaults are deliberately
// conservative on the data-sharing dimensions (email to sponsors stays OFF) and
// permissive only where it makes the conference work as expected (being in the
// directory, receiving messages). Analytics consent is honoured by the rest of
// the app before any usage event is recorded.
import mongoose from 'mongoose';

const PrivacySettingsSchema = new mongoose.Schema(
  {
    // The owner. Unique so there is exactly one settings document per attendee.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },

    // Appear in the attendee directory and be findable by other attendees.
    discoverable: { type: Boolean, default: true },

    // Let sponsors who scan/connect with me receive my email address.
    // Off by default — sharing contact details with sponsors is opt-in.
    shareEmailWithSponsors: { type: Boolean, default: false },

    // Allow other attendees to start a direct message thread with me.
    allowMessages: { type: Boolean, default: true },

    // Permit anonymised product analytics. When false the client suppresses
    // analytics events entirely.
    analyticsConsent: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export default mongoose.model('PrivacySettings', PrivacySettingsSchema);
