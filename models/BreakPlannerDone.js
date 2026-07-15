// ===== CONVENE BACKEND: models/BreakPlannerDone.js =====
// Break Planner — the suggested break windows themselves are computed on the fly
// from the gaps between an attendee's saved sessions, so they are NOT persisted.
// What we DO persist is the attendee ticking a suggested break as "taken": one
// row per (user, event, slotKey), where slotKey is the deterministic identifier
// the planner assigns to each gap (e.g. the start/end timestamps of the gap).
// This is owner-private data — only the user who ticked a break ever reads it
// back. Re-ticking the same slot upserts in place so the toggle stays idempotent.
import mongoose from 'mongoose';

const BreakPlannerDoneSchema = new mongoose.Schema(
  {
    // The attendee who ticked this break as taken (owner — never shared).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the break belongs to (the planner is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The deterministic identifier the planner assigns to a suggested gap, so a
    // ticked break can be matched back to its computed slot on the next read.
    slotKey: { type: String, required: true, trim: true, maxlength: 120 }
  },
  { timestamps: true }
);

// One "taken" row per (user, event, slotKey) — re-ticking upserts in place.
BreakPlannerDoneSchema.index({ user: 1, event: 1, slotKey: 1 }, { unique: true });

export default mongoose.model('BreakPlannerDone', BreakPlannerDoneSchema);
