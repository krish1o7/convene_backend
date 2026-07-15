// ===== CONVENE BACKEND: models/AttendeeNeeds.js =====
// One dietary & accessibility-needs profile per attendee, per event. Conferences
// cater meals and arrange rooms ahead of time, so this is the data organizers
// aggregate to plan inclusively — and the data attendees own about themselves.
// The (user, event) pair is unique: each account has exactly one document for a
// given event, created lazily with empty defaults the first time it's read.
import mongoose from 'mongoose';

const AttendeeNeedsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    // The event these needs apply to. Dietary/access requirements are scoped to
    // a single conference, since catering and venues differ event to event.
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true
    },

    // Free-form-ish dietary tags (validated against a whitelist in the route),
    // e.g. "Vegetarian", "Vegan", "Halal", "Gluten-free", "Nut allergy".
    dietary: { type: [String], default: [] },

    // Accessibility accommodations the attendee needs on-site, e.g.
    // "Wheelchair access", "Captions", "Sign language", "Quiet space".
    accessibility: { type: [String], default: [] },

    // Anything the structured tags can't capture (severe allergy specifics,
    // service-animal notes, a companion's seating, etc.).
    notes: { type: String, default: '', trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

// Exactly one needs document per attendee per event.
AttendeeNeedsSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('AttendeeNeeds', AttendeeNeedsSchema);
