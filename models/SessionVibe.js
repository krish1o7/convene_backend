// ===== CONVENE BACKEND: models/SessionVibe.js =====
// A one-tap "vibe" reaction from an attendee on a single session — a fast,
// emotional read of the room, distinct from formal star ratings. Each attendee
// has at most one vibe per session: tapping again upserts (overwrites) their
// pick rather than stacking. The four vibes form a low→high engagement scale
// (lost → ok → engaged → inspired), which the route aggregates into live counts
// so the room can see its collective mood at a glance.
import mongoose from 'mongoose';

const SessionVibeSchema = new mongoose.Schema(
  {
    // The event this vibe belongs to (vibes are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session being reacted to.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // The attendee who tapped. Recorded so the route can enforce one vibe per
    // user per session (via the unique compound index) and resolve "my pick".
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The chosen vibe on the engagement scale.
    vibe: {
      type: String,
      enum: ['lost', 'ok', 'engaged', 'inspired'],
      required: true
    }
  },
  { timestamps: true }
);

// One vibe per user per session — the upsert key. A second tap updates the
// existing document rather than inserting a duplicate.
SessionVibeSchema.index({ session: 1, user: 1 }, { unique: true });

export default mongoose.model('SessionVibe', SessionVibeSchema);
