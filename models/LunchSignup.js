// ===== CONVENE BACKEND: models/LunchSignup.js =====
// An attendee's Lunch Roulette signup state for an event. Exactly one signup
// exists per (user, event): it records whether they're currently opted in and,
// if so, which LunchGroup they were assigned to. Opting out flips `optedIn`
// off and clears `assignedGroup` (the route also pulls them from the group's
// members), so the signup is the single source of truth for "am I in, and where
// do I sit?". Keeping it as its own document (rather than a flag on membership)
// lets the GET path report the user's state and a count of others opted in
// without scanning every group.
import mongoose from 'mongoose';

const LunchSignupSchema = new mongoose.Schema(
  {
    // The attendee this signup belongs to.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this signup is scoped to.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Whether the attendee is currently opted in to lunch roulette.
    optedIn: { type: Boolean, default: false },
    // The group they were assigned to (null when opted out / not yet assigned).
    assignedGroup: { type: mongoose.Schema.Types.ObjectId, ref: 'LunchGroup', default: null }
  },
  { timestamps: true }
);

// One signup per attendee per event — the unique key the opt-in path upserts on.
LunchSignupSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('LunchSignup', LunchSignupSchema);
