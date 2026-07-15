// ===== CONVENE BACKEND: models/Amenity.js =====
// A venue amenity for an event — the practical things attendees hunt for at a
// conference: restrooms, water refill stations, ATMs, lockers, charging points,
// prayer / quiet rooms, first aid, and coat check. Each amenity is pinned to a
// human-readable location (and optional floor) with a short note (e.g. "behind
// the main stage", "accessible"). Amenities are event-scoped and read-only to
// attendees; the `kind` enum drives the category filter and the per-kind icon in
// the client.
import mongoose from 'mongoose';

const AmenitySchema = new mongoose.Schema(
  {
    // The event this amenity belongs to (the finder is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which category of amenity this is — drives the filter chips and icon.
    kind: {
      type: String,
      enum: ['restroom', 'water', 'atm', 'locker', 'charging', 'prayer', 'firstaid', 'coatcheck'],
      required: true
    },
    // A short display name, e.g. "Main Hall Restrooms" or "North Water Station".
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Where to find it, in human terms, e.g. "Behind the registration desk".
    location: { type: String, required: true, trim: true, maxlength: 200 },
    // Optional floor / level label, e.g. "Ground", "L2", "Mezzanine".
    floor: { type: String, default: '', trim: true, maxlength: 60 },
    // Optional extra detail, e.g. "Wheelchair accessible" or "24/7".
    note: { type: String, default: '', trim: true, maxlength: 300 }
  },
  { timestamps: true }
);

// The primary read path: an event's amenities, grouped by kind then by name.
AmenitySchema.index({ event: 1, kind: 1, name: 1 });

export default mongoose.model('Amenity', AmenitySchema);
