// ===== CONVENE BACKEND: models/SurvivalKitProgress.js =====
// An attendee's personal progress through the conference "survival kit" — the
// curated checklist of essentials to bring or do (water bottle, charger, business
// cards, comfortable shoes, snacks, a note-taking setup). The kit catalog itself
// lives in the route as a fixed list; this model only stores the *user's* state:
// which catalog items they've checked off. It's owner-scoped (one document per
// user + event) and reads/writes are restricted to that owner. `checkedItems` is a
// set of catalog keys, so each item counts at most once and "did I pack this?" is
// a cheap membership test.
import mongoose from 'mongoose';

const SurvivalKitProgressSchema = new mongoose.Schema(
  {
    // The attendee who owns this progress — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this checklist belongs to (progress is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The set of catalog item keys the attendee has checked off (packed/done).
    // Stored as plain strings keyed to the static catalog in routes/survivalkit.js.
    checkedItems: [{ type: String }]
  },
  { timestamps: true }
);

// One progress document per user per event; also the primary read path.
SurvivalKitProgressSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('SurvivalKitProgress', SurvivalKitProgressSchema);
