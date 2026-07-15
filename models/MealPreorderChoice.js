// ===== CONVENE BACKEND: models/MealPreorderChoice.js =====
// An attendee's single pre-committed pick for one meal slot. Catering reads
// these to plan portions per option (and per dietary tag). A user has at most
// one choice per slot — re-choosing upserts in place rather than stacking — so a
// compound unique index on (user, slot) keeps the relationship one-to-one.
import mongoose from 'mongoose';

const MealPreorderChoiceSchema = new mongoose.Schema(
  {
    // The attendee who made the pick.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Denormalized event reference so choices can be scoped/cleaned per event.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The meal slot this pick is for.
    slot: { type: mongoose.Schema.Types.ObjectId, ref: 'MealPreorderSlot', required: true, index: true },
    // Which option (by its stable `key`) the attendee committed to.
    optionKey: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

// One choice per user per slot — the upsert target for POST /:slotId/choose.
MealPreorderChoiceSchema.index({ user: 1, slot: 1 }, { unique: true });

export default mongoose.model('MealPreorderChoice', MealPreorderChoiceSchema);
