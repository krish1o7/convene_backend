// ===== CONVENE BACKEND: models/GoodieItem.js =====
// A digital goodie-bag item for an event — a sponsor-provided freebie, discount
// code, trial, or download that attendees can claim. Each item carries the code
// that's revealed once claimed, an optional supply `limit` (0 means unlimited),
// and the set of users who have claimed it. `claimedBy` is a toggle-free,
// add-only set: a claim is permanent and counts each attendee exactly once, so
// "did I claim it?" is a cheap membership test and "remaining" is a simple
// subtraction against the limit. The route enforces the limit atomically so a
// near-empty item can't be over-claimed by concurrent requests.
import mongoose from 'mongoose';

const GoodieItemSchema = new mongoose.Schema(
  {
    // The event this goodie belongs to (the bag is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The sponsor / brand offering the goodie (free-form display name).
    sponsor: { type: String, required: true, trim: true, maxlength: 120 },
    // Short headline for the goodie (e.g. "20% off annual plan").
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // Longer description of what the attendee gets and any terms.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // The code / link revealed to an attendee once they've claimed the goodie.
    code: { type: String, required: true, trim: true, maxlength: 200 },
    // What flavour of goodie this is, used for the card's icon and label.
    kind: {
      type: String,
      enum: ['discount', 'trial', 'download', 'freebie'],
      default: 'freebie'
    },
    // Supply cap. 0 means unlimited; otherwise at most `limit` attendees may claim.
    limit: { type: Number, default: 0, min: 0 },
    // The set of users who have claimed this goodie, add-only and counted for
    // the "remaining" badge and the per-user "claimed" flag.
    claimedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's goodies, newest first.
GoodieItemSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('GoodieItem', GoodieItemSchema);
