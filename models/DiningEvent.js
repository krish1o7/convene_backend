// ===== CONVENE BACKEND: models/DiningEvent.js =====
// An organized group dinner during an event — a booked table at a local
// restaurant that attendees can grab a seat at. Each dinner has a restaurant,
// a cuisine, a short description, a location, a start time, a price level
// (0–3, rendered as $–$$$$), and a fixed capacity. Attendees claim a seat by
// adding themselves to `seats`; that set is toggleable so each person counts
// once and "did I join?" is a cheap membership test. Capacity is enforced at
// join time in the route.
import mongoose from 'mongoose';

const DiningEventSchema = new mongoose.Schema(
  {
    // The event this dinner belongs to (dinners are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The restaurant's name, e.g. "Osteria Vino".
    restaurant: { type: String, required: true, trim: true, maxlength: 160 },
    // The cuisine tag — drives the Pill in the UI, e.g. "Italian".
    cuisine: { type: String, default: '', trim: true, maxlength: 80 },
    // A short blurb about the dinner.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Where to meet / the restaurant address, e.g. "12 Harbor St".
    location: { type: String, default: '', trim: true, maxlength: 200 },
    // When the dinner starts.
    startTime: { type: Date, required: true },
    // Rough cost, 0 (cheap) → 3 (pricey), rendered as $–$$$$.
    priceLevel: { type: Number, default: 1, min: 0, max: 3 },
    // How many seats the table holds.
    capacity: { type: Number, default: 6, min: 1 },
    // The set of users who've claimed a seat. Toggled on join; counted for spots-left.
    seats: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's dinners in chronological order.
DiningEventSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('DiningEvent', DiningEventSchema);
