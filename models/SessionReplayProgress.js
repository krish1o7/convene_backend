// ===== CONVENE BACKEND: models/SessionReplayProgress.js =====
// One attendee's watch progress for a single recorded session. Kept separate from
// the shared SessionReplay catalog so each person's progress is private and the
// catalog stays read-only. `percentWatched` is a 0–100 high-water mark the client
// upserts as it plays. The (user, replay) pair is unique so progress is a single
// row per person per replay.
import mongoose from 'mongoose';

const SessionReplayProgressSchema = new mongoose.Schema(
  {
    // The attendee whose progress this is (owner-private data).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this progress is scoped to (mirrors the replay's event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The replay being watched.
    replay: { type: mongoose.Schema.Types.ObjectId, ref: 'SessionReplay', required: true },
    // How far through the recording the user has watched, 0–100.
    percentWatched: { type: Number, default: 0, min: 0, max: 100 }
  },
  { timestamps: true }
);

// One progress row per user per replay — the upsert key.
SessionReplayProgressSchema.index({ user: 1, replay: 1 }, { unique: true });

export default mongoose.model('SessionReplayProgress', SessionReplayProgressSchema);
