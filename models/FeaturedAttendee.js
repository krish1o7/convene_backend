// ===== CONVENE BACKEND: models/FeaturedAttendee.js =====
// A Featured Attendee — an organizer-curated "people to meet" spotlight for an
// event. Organizers hand-pick notable attendees (keynote speakers, program
// chairs, sponsors' leads) and write a short blurb plus a few topic tags so
// other attendees know who to seek out. The spotlight is event-scoped and
// ordered by an explicit `order` field so organizers control the lineup; ties
// fall back to creation order. This is organizer-authored content, so writes are
// gated by EventMembership role 'organizer' in the route.
import mongoose from 'mongoose';

const FeaturedAttendeeSchema = new mongoose.Schema(
  {
    // The event this spotlight belongs to (the lineup is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The featured person's display name.
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Their affiliation (university, company, lab) shown under the name.
    affiliation: { type: String, default: '', trim: true, maxlength: 160 },
    // A short spotlight blurb — why they're worth meeting.
    blurb: { type: String, default: '', trim: true, maxlength: 600 },
    // A handful of conversation topics, rendered as Pills in the app.
    topics: [{ type: String, trim: true, maxlength: 40 }],
    // Explicit ordering within the lineup; organizers control the sequence.
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's featured attendees, ordered by `order`
// (ties broken by creation order in the route).
FeaturedAttendeeSchema.index({ event: 1, order: 1, createdAt: 1 });

export default mongoose.model('FeaturedAttendee', FeaturedAttendeeSchema);
