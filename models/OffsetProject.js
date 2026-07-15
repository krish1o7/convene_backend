// ===== CONVENE BACKEND: models/OffsetProject.js =====
// A carbon-offset project an attendee can pledge toward to symbolically offset
// their conference footprint. Projects are event-scoped and organizer-curated:
// each names a real-world category (forestry, renewable energy, or community
// programmes), carries a human-readable price label, and a short description.
// Pledges (see OffsetPledge) reference a project; no real payment is taken — the
// whole flow is illustrative and meant to nudge awareness, not to transact.
import mongoose from 'mongoose';

const OffsetProjectSchema = new mongoose.Schema(
  {
    // The event this offset project is offered within (the catalogue is
    // event-scoped, so each conference curates its own options).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The project's display name (e.g. "Highland Reforestation").
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // The category of offset, used to pick an icon and group projects.
    kind: {
      type: String,
      enum: ['forestry', 'renewable', 'community'],
      default: 'forestry'
    },
    // A human-readable price label (illustrative only — e.g. "~£12 / tonne").
    // Kept as a label, not a number, since no real payment is taken.
    pricePerTonneLabel: { type: String, default: '', trim: true, maxlength: 80 },
    // A short description of what the project funds.
    description: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// The primary read path: an event's offset catalogue, newest first.
OffsetProjectSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('OffsetProject', OffsetProjectSchema);
