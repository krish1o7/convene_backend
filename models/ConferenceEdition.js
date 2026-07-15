// ===== CONVENE BACKEND: models/ConferenceEdition.js =====
// A past (or current) edition of the conference — one row per year. The History
// timeline reads these to let attendees browse where the conference has been:
// the host city, that year's theme, how many people attended, and a single
// memorable highlight. Editions are event-scoped so each conference series owns
// its own history, and the primary read path is newest-year-first.
import mongoose from 'mongoose';

const ConferenceEditionSchema = new mongoose.Schema(
  {
    // The event (conference series) this edition belongs to.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The calendar year of this edition (e.g. 2019). Used for sorting and the
    // prominent year label on each timeline Card.
    year: { type: Number, required: true },
    // The host city for that year.
    city: { type: String, required: true, trim: true, maxlength: 120 },
    // That year's theme or tagline.
    theme: { type: String, default: '', trim: true, maxlength: 200 },
    // How many people attended that edition.
    attendees: { type: Number, default: 0, min: 0 },
    // A single memorable highlight from that edition.
    highlight: { type: String, default: '', trim: true, maxlength: 400 }
  },
  { timestamps: true }
);

// The primary read path: an event's editions, newest year first.
ConferenceEditionSchema.index({ event: 1, year: -1 });

export default mongoose.model('ConferenceEdition', ConferenceEditionSchema);
