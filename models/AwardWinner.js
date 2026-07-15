// ===== CONVENE BACKEND: models/AwardWinner.js =====
// An award winner in an event's Awards Gallery — a curated record of a
// conference honor and the person (or team) who received it. Each entry names
// the award category (e.g. Best Paper, Best Demo), the winner, the awarded work,
// the year it was conferred, and a short blurb describing why it was recognized.
// The gallery is event-scoped and read-only to attendees; it is seeded/curated
// by organizers, so the model captures the honoree rather than any per-user
// interaction state.
import mongoose from 'mongoose';

const AwardWinnerSchema = new mongoose.Schema(
  {
    // The event this award belongs to (the gallery is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The award category this entry sits under (used to group the gallery).
    category: { type: String, required: true, trim: true, maxlength: 120 },
    // The name of the winner — a person or team.
    winnerName: { type: String, required: true, trim: true, maxlength: 200 },
    // The awarded work — the paper, demo, talk, or project that earned the honor.
    work: { type: String, default: '', trim: true, maxlength: 300 },
    // The year the award was conferred (drives the desc sort within a category).
    year: { type: Number, required: true, index: true },
    // A short description of why the work was recognized.
    blurb: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// The primary read path: an event's award winners, most-recent year first
// (category grouping is applied in the route after projection).
AwardWinnerSchema.index({ event: 1, year: -1 });

export default mongoose.model('AwardWinner', AwardWinnerSchema);
