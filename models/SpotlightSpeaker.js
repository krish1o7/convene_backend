// ===== CONVENE BACKEND: models/SpotlightSpeaker.js =====
// A "speaker of the day" spotlight entry for an event. Organizers curate a small
// rotation of featured speakers; the client surfaces one per day (matched on a
// YYYY-MM-DD `day`, or 'any' for an evergreen pick) plus the speakers coming up
// next. Each entry is purely presentational, member-readable content scoped to a
// single event — there is no per-attendee state, so the read path projects the
// document straight through keyed by `id`.
import mongoose from 'mongoose';

const SpotlightSpeakerSchema = new mongoose.Schema(
  {
    // The event this spotlight belongs to (the rotation is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The featured speaker's display name (drives the avatar and headline).
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Where the speaker is from — institution, company, or lab.
    affiliation: { type: String, default: '', trim: true, maxlength: 160 },
    // The headline talk being spotlighted.
    talkTitle: { type: String, default: '', trim: true, maxlength: 200 },
    // A short bio shown in the hero card.
    bio: { type: String, default: '', trim: true, maxlength: 800 },
    // A light "fun fact" callout to humanize the spotlight.
    funFact: { type: String, default: '', trim: true, maxlength: 280 },
    // The day this spotlight is featured: a YYYY-MM-DD string, or 'any' for an
    // evergreen pick used when no dated entry matches today.
    day: { type: String, default: 'any', trim: true },
    // Manual ordering for the rotation; lower comes first.
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's spotlight rotation, in curated order.
SpotlightSpeakerSchema.index({ event: 1, order: 1 });

export default mongoose.model('SpotlightSpeaker', SpotlightSpeakerSchema);
