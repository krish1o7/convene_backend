// ===== CONVENE BACKEND: models/TravelPost.js =====
// A travel-coordination post inside an event: someone either offering a ride
// (a seat in their car, a shared taxi) or requesting to tag along on someone
// else's. Posts are event-scoped — they only make sense in the context of a
// single conference's venue and dates. "joiners" is a toggleable set of users
// who've signed onto the post; for offers it's capped by the seat count, and it
// powers both the joiner badge and the cheap "have I joined?" membership test.
import mongoose from 'mongoose';

const TravelPostSchema = new mongoose.Schema(
  {
    // The event this travel plan belongs to.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Who posted it — the trip's organizer / requester.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Offering a ride vs. looking for one.
    kind: { type: String, enum: ['offer', 'request'], required: true },
    // How they're getting there.
    mode: { type: String, enum: ['car', 'taxi', 'transit', 'walk'], default: 'car' },
    // Free-text endpoints of the trip (e.g. "Airport", "Hilton Downtown").
    origin: { type: String, required: true, trim: true, maxlength: 160 },
    destination: { type: String, required: true, trim: true, maxlength: 160 },
    // When the trip departs.
    time: { type: Date, required: true },
    // Available seats for an offer (ignored for requests).
    seats: { type: Number, default: 1, min: 0, max: 12 },
    // Optional extra context (luggage, meeting point, splitting costs…).
    note: { type: String, default: '', trim: true, maxlength: 500 },
    // The set of users who've joined this trip. Toggled on join; counted for the badge.
    joiners: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's upcoming trips, soonest departure first.
TravelPostSchema.index({ event: 1, time: 1 });

export default mongoose.model('TravelPost', TravelPostSchema);
