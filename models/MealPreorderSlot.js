// ===== CONVENE BACKEND: models/MealPreorderSlot.js =====
// A meal slot an attendee can pre-commit a choice for, so catering can plan
// ahead with dietary awareness. Each slot is event-scoped (e.g. "Day 1 Lunch")
// and carries a set of selectable options; every option has a stable `key`, a
// display `name`, and a list of dietary `tags` (e.g. vegan, gluten-free) used to
// build the diet Pills in the client. `startTime` lets the board surface
// upcoming meals first (with a fallback to the earliest when none are upcoming).
// The attendee's actual pick lives in MealPreorderChoice, keyed by `optionKey`.
import mongoose from 'mongoose';

// A single selectable meal option within a slot. Embedded (not a separate
// collection) because options only ever exist in the context of their slot.
const MealPreorderOptionSchema = new mongoose.Schema(
  {
    // Stable identifier referenced by a MealPreorderChoice's `optionKey`.
    key: { type: String, required: true, trim: true },
    // Human-facing dish name shown on the option row.
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // Dietary tags rendered as Pills (e.g. 'vegan', 'gluten-free', 'halal').
    tags: [{ type: String, trim: true }]
  },
  { _id: false }
);

const MealPreorderSlotSchema = new mongoose.Schema(
  {
    // The event this meal slot belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Human label for the meal sitting (e.g. "Day 1 Lunch", "Gala Dinner").
    mealLabel: { type: String, required: true, trim: true, maxlength: 160 },
    // The selectable options for this meal, each with its own dietary tags.
    options: { type: [MealPreorderOptionSchema], default: [] },
    // When the meal is served — used to order the board (soonest first) and to
    // fall back to the earliest slot when nothing is upcoming.
    startTime: { type: Date, required: true }
  },
  { timestamps: true }
);

// The primary read path: an event's meal slots ordered by serving time.
MealPreorderSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('MealPreorderSlot', MealPreorderSlotSchema);
