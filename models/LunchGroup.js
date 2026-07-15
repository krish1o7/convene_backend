// ===== CONVENE BACKEND: models/LunchGroup.js =====
// A Lunch Roulette group — a small, randomly-assembled table of attendees who
// signed up to share a meal around a shared topic (a low-stakes networking
// icebreaker). Groups are event-scoped and pinned to a meal slot (e.g.
// "Lunch — Day 1"). `members` is the set of users assigned to this table, kept
// at or below `capacity`; the assignment route fills open groups before
// creating new ones, so tables stay full and conversation flows. `table` is a
// human-readable label (e.g. "Table 7") shown to attendees so they can find
// each other.
import mongoose from 'mongoose';

const LunchGroupSchema = new mongoose.Schema(
  {
    // The event this lunch group belongs to (signup is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which meal slot this table is for (e.g. "Lunch — Day 1").
    mealLabel: { type: String, required: true, trim: true, maxlength: 120, default: 'Lunch' },
    // The shared interest the table is grouped around (the conversation seed).
    topic: { type: String, required: true, trim: true, maxlength: 120 },
    // The attendees assigned to this table, capped at `capacity`.
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // How many seats the table holds before a new group is opened.
    capacity: { type: Number, default: 6, min: 1 },
    // A human-readable table label so attendees can find each other (e.g. "Table 3").
    table: { type: String, default: '', trim: true, maxlength: 60 }
  },
  { timestamps: true }
);

// The primary read path: groups for an event, grouped by topic and filled in
// creation order so open tables are reused before new ones are opened.
LunchGroupSchema.index({ event: 1, topic: 1, createdAt: 1 });

export default mongoose.model('LunchGroup', LunchGroupSchema);
