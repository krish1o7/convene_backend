// ===== CONVENE BACKEND: models/EarnedBadge.js =====
// A record that a user has earned a particular badge at an event. The badge
// catalog itself is static (defined in routes/badges.js); this collection only
// stores the *unlocks*, one row per (user, event, badgeKey). We keep it sparse —
// absence of a row means "not earned yet" — so the catalog endpoint can left-join
// each badge against the signed-in user's earned set cheaply. Re-claiming is a
// no-op thanks to the unique compound index.
import mongoose from 'mongoose';

const EarnedBadgeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The catalog key (e.g. "early_bird"); matched against the static catalog.
    badgeKey: { type: String, required: true, trim: true, maxlength: 60 },
    // When the badge was unlocked — surfaced to the UI as the "earned on" date.
    earnedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One unlock per (user, event, badge): claiming a badge twice updates in place.
EarnedBadgeSchema.index({ user: 1, event: 1, badgeKey: 1 }, { unique: true });

export default mongoose.model('EarnedBadge', EarnedBadgeSchema);
