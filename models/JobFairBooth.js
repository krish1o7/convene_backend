// ===== CONVENE BACKEND: models/JobFairBooth.js =====
// A scheduled recruiting booth at an event's job fair — distinct from the
// opportunity board and the interview scheduler. Each booth is a company hosting
// a timed window at a location, hiring for a set of roles, with a fixed capacity
// of attendees who can RSVP to drop by. Attendees RSVP by adding themselves to
// `rsvps`; that set is toggleable so each person counts once and "did I RSVP?"
// is a cheap membership test. Capacity is enforced at RSVP time in the route.
import mongoose from 'mongoose';

const JobFairBoothSchema = new mongoose.Schema(
  {
    // The event this booth belongs to (the job fair is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The hiring company hosting the booth.
    company: { type: String, required: true, trim: true, maxlength: 160 },
    // The roles this company is recruiting for — rendered as Pills in the UI.
    roles: [{ type: String, trim: true, maxlength: 120 }],
    // When the booth's window starts.
    startTime: { type: Date, required: true },
    // Where the booth is, e.g. "Hall B, Table 12".
    location: { type: String, default: '', trim: true, maxlength: 160 },
    // How many attendees the booth window can hold.
    capacity: { type: Number, default: 20, min: 1 },
    // The set of users who've RSVP'd. Toggled on RSVP; counted for spots-left.
    rsvps: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's booths in chronological order.
JobFairBoothSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('JobFairBooth', JobFairBoothSchema);
