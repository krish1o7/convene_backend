// ===== CONVENE BACKEND: models/PhotoSpot.js =====
// A designated photo spot / scenic backdrop around an event's venue — a curated
// place worth a snapshot (a mural, a skyline terrace, a branded step-and-repeat).
// Each spot is event-scoped and carries a short description plus a `hint` that
// nudges attendees to where it actually is. Attendees mark themselves as having
// visited by adding to `visitedBy`; that set is toggleable so each person counts
// once and "did I visit?" is a cheap membership test, while its length powers the
// per-spot visit count and the "N of M spots found" header in the UI.
import mongoose from 'mongoose';

const PhotoSpotSchema = new mongoose.Schema(
  {
    // The event this photo spot belongs to (spots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The spot's name, e.g. "Rooftop Skyline" or "Mural Wall".
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // A short blurb about what makes the spot worth a photo.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Where it is, e.g. "Level 3 Terrace" or "Outside Hall B".
    location: { type: String, default: '', trim: true, maxlength: 200 },
    // A nudge for finding or framing the shot, e.g. "Best light in the morning".
    hint: { type: String, default: '', trim: true, maxlength: 300 },
    // The set of users who've marked this spot visited. Toggled on visit and
    // counted for the per-spot visit count and the overall progress header.
    visitedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's spots, newest first (ordering is applied in
// the route after projection).
PhotoSpotSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('PhotoSpot', PhotoSpotSchema);
