// ===== CONVENE BACKEND: models/WeatherOutlook.js =====
// Weather & Packing — the venue weather outlook for an event. The forecast is
// SYNTHETIC and deterministic (derived from the event's id and dates, not an
// external API), so the same event always yields the same illustrative outlook
// for the demo. This schema documents the shape the route generates and projects;
// daily entries are not persisted per-day rows but a `days` array snapshot, with
// a small set of `packingTips` derived from the conditions. Read-only: there are
// no writes that mutate shared state, so no capacity or membership gating beyond
// the route's auth.
import mongoose from 'mongoose';

// One day of the outlook: a calendar date, a high/low in Celsius, a coarse
// condition string, and a chance-of-precipitation percentage.
const WeatherDaySchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    highC: { type: Number, required: true },
    lowC: { type: Number, required: true },
    // Coarse condition bucket the UI maps to an SF icon and the tips derive from.
    condition: {
      type: String,
      enum: ['sunny', 'cloudy', 'rain', 'storm'],
      default: 'sunny'
    },
    precipChance: { type: Number, min: 0, max: 100, default: 0 }
  },
  { _id: false }
);

const WeatherOutlookSchema = new mongoose.Schema(
  {
    // The event this outlook belongs to (one outlook snapshot per event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The venue city the outlook is for (echoed back so the UI has a header).
    city: { type: String, default: '' },
    // The per-day forecast, soonest first.
    days: { type: [WeatherDaySchema], default: [] },
    // Human-readable packing tips derived from the daily conditions.
    packingTips: { type: [String], default: [] }
  },
  { timestamps: true }
);

WeatherOutlookSchema.index({ event: 1 });

export default mongoose.model('WeatherOutlook', WeatherOutlookSchema);
