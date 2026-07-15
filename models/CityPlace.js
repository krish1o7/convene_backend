// ===== CONVENE BACKEND: models/CityPlace.js =====
// A local recommendation around the venue — the curated "City Guide" for an
// event: where to grab coffee, eat, see the sights, or run an essential errand.
// Each place is scoped to a single event and tagged with a category so the app
// can offer a quick chip filter. Attendees "save" places they want to remember;
// saving is a toggleable set so each person counts exactly once and "did I save
// this?" is a cheap membership test.
import mongoose from 'mongoose';

const CityPlaceSchema = new mongoose.Schema(
  {
    // The event this recommendation belongs to.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Display name of the place (e.g. "Blue Bottle Coffee").
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // Coarse category used for the chip filter and the card icon.
    category: {
      type: String,
      enum: ['food', 'coffee', 'sights', 'essentials', 'nightlife'],
      default: 'food'
    },
    // Short blurb describing the place.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Human-readable distance from the venue (e.g. "5 min walk").
    distance: { type: String, default: '', trim: true, maxlength: 80 },
    // Price level, 0 (free / n/a) through 3 ($$$), rendered as "$" pips.
    priceLevel: { type: Number, default: 0, min: 0, max: 3 },
    // Optional external link (menu, map, website).
    url: { type: String, default: '', trim: true, maxlength: 600 },
    // The set of users who saved this place. Toggled on save; counted for the badge.
    savedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's places, newest first.
CityPlaceSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('CityPlace', CityPlaceSchema);
