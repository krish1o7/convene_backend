// ===== CONVENE BACKEND: models/TravelFootprint.js =====
// An attendee's self-reported travel carbon footprint for an event — their
// private estimate of how much CO2 their journey to the conference cost, plus
// whether they've pledged to offset it. Owner-scoped (each belongs to a single
// user + event); there is at most one footprint per user per event, upserted as
// the attendee revises their travel mode or distance. `estimateKg` is computed
// server-side from `mode` + `distanceKm` via simple per-km emission factors, so
// the number is consistent across attendees and can't be spoofed by the client.
import mongoose from 'mongoose';

const TravelFootprintSchema = new mongoose.Schema(
  {
    // The attendee who owns this footprint — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this footprint belongs to (footprints are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // How the attendee travelled — drives the per-km emission factor.
    mode: {
      type: String,
      enum: ['flight_short', 'flight_long', 'train', 'car', 'local'],
      default: 'local'
    },
    // One-way distance travelled, in kilometres.
    distanceKm: { type: Number, default: 0, min: 0 },
    // The computed CO2 estimate in kilograms (mode factor × distance), set server-side.
    estimateKg: { type: Number, default: 0, min: 0 },
    // Whether the attendee has pledged to offset this footprint.
    offsetPledged: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// At most one footprint per user per event; also the primary read path.
TravelFootprintSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('TravelFootprint', TravelFootprintSchema);
