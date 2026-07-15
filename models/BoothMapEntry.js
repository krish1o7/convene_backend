// ===== CONVENE BACKEND: models/BoothMapEntry.js =====
// An exhibitor booth on an event's expo floor, for the Booth Map locator. Each
// entry belongs to a sponsor and is placed at a numbered location within a hall
// and zone, so attendees can find it on the floor. Attendees keep a personal
// "saved to visit" list via the `savedBy` set — a toggleable set of users, so
// each person counts exactly once and "did I save it?" is a cheap membership
// test. Read access is event-scoped (gated by EventMembership in the route), not
// owner-private.
//
// NB: registered under a Booth-Map-specific model name (BoothMapEntry) to avoid
// colliding with the pre-existing 'Booth' model, which has a different schema.
import mongoose from 'mongoose';

const BoothMapEntrySchema = new mongoose.Schema(
  {
    // The event whose expo floor this booth sits on (the floor is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The exhibiting sponsor's display name shown on the booth card.
    sponsor: { type: String, required: true, trim: true, maxlength: 160 },
    // The booth's number/label on the floor (e.g. "B12"); kept as a string so
    // alphanumeric booth codes are supported.
    boothNumber: { type: String, required: true, trim: true, maxlength: 40 },
    // The zone the booth is grouped into (used for the zone filter chips).
    zone: { type: String, trim: true, default: '', maxlength: 80 },
    // The hall the booth is located in.
    hall: { type: String, trim: true, default: '', maxlength: 80 },
    // A short blurb about the exhibitor / what they're showing.
    description: { type: String, trim: true, default: '', maxlength: 600 },
    // The set of users who saved this booth to visit, toggled on save and used
    // for the bookmark state.
    savedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's booths, ordered for the floor list. Zone is
// included so the zone-filtered query stays index-friendly.
BoothMapEntrySchema.index({ event: 1, zone: 1, boothNumber: 1 });

export default mongoose.model('BoothMapEntry', BoothMapEntrySchema);
