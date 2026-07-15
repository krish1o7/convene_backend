// ===== CONVENE BACKEND: models/NewcomerProgress.js =====
// A first-timer's orientation progress for an event — a tiny, private bit of
// onboarding state. The orientation step *catalog* lives in the route (it's a
// fixed editorial list, not user data); this model only records which step keys
// a given attendee has checked off and whether they've opted in to being matched
// with a first-timer buddy. One row per (user, event): owner-scoped, so reads
// and writes are restricted to the attendee themselves.
import mongoose from 'mongoose';

const NewcomerProgressSchema = new mongoose.Schema(
  {
    // The first-timer this progress belongs to — reads/writes restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this orientation is for (orientation is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The set of orientation step keys the attendee has marked done. These are
    // the catalog keys (e.g. 'profile', 'sessions') — a toggleable set, so each
    // step counts at most once.
    completedSteps: [{ type: String }],
    // Whether the attendee wants to be matched with a fellow first-timer buddy.
    wantsBuddy: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: one progress row per attendee per event.
NewcomerProgressSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('NewcomerProgress', NewcomerProgressSchema);
