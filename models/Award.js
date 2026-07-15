// ===== CONVENE BACKEND: models/Award.js =====
// A people's-choice award attached to an event (e.g. "Best Paper", "Best Demo").
// Each award carries a fixed slate of nominees, embedded inline since they're
// small and always read together with the award. Nominees are keyed by a stable
// `key` (not their array position) so votes can reference them safely even if the
// slate is reordered. `open` gates whether voting is currently accepted; the
// actual votes live in AwardVote, one per user per award, so tallies are derived
// rather than stored here.
import mongoose from 'mongoose';

// A single candidate on an award's ballot. `key` is the stable identifier a vote
// points at; title/subtitle are display-only.
const NomineeSchema = new mongoose.Schema(
  {
    // Stable identifier referenced by AwardVote.nomineeKey.
    key: { type: String, required: true, trim: true, maxlength: 80 },
    // Display name of the nominee (e.g. a paper title or person's name).
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // Optional secondary line (authors, affiliation, session, etc.).
    subtitle: { type: String, default: '', trim: true, maxlength: 200 }
  },
  { _id: false }
);

const AwardSchema = new mongoose.Schema(
  {
    // The event this award belongs to (awards are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Display name of the award (e.g. "Best Paper").
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Longer description of what the award recognizes.
    description: { type: String, default: '', trim: true, maxlength: 500 },
    // The fixed slate of candidates attendees vote between.
    nominees: { type: [NomineeSchema], default: [] },
    // Whether voting is currently accepted. Closed awards still show their tally.
    open: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// The primary read path: all awards within an event, newest first.
AwardSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('Award', AwardSchema);
