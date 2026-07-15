// ===== CONVENE BACKEND: models/DayPlanSave.js =====
// A saved day-plan itinerary — the ordered set of sessions an attendee committed
// to after the app auto-suggested a full day from their interests. This is owner-
// private (one save per user per event): the user owns their plan, and re-saving
// upserts in place so there is never more than one. Distinct from per-slot
// recommendations and from individually saved sessions — this captures the whole
// interest-matched day as a single artifact the attendee chose to keep.
import mongoose from 'mongoose';

const DayPlanSaveSchema = new mongoose.Schema(
  {
    // The owner of this saved plan. Plans are private to the user.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this plan is for (the suggested day is built from this event's
    // sessions).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The ordered list of sessions the attendee saved, one per time slot.
    sessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Session' }]
  },
  { timestamps: true }
);

// One saved plan per (user, event) — re-saving updates in place.
DayPlanSaveSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('DayPlanSave', DayPlanSaveSchema);
