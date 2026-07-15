// ===== CONVENE BACKEND: models/IncidentReport.js =====
// A confidential incident report filed against an event's code of conduct.
// Reports are private by design: they are stored for organizer triage and never
// surfaced publicly. The reporter is optional so an attendee can file
// anonymously — when `anonymous` is true we deliberately do not record who filed
// it, and even non-anonymous reports keep the reporter hidden from everyone but
// the organizers reviewing them. Each report carries a category, a free-text
// description, an optional location, and a triage status that organizers move
// from open → reviewing → resolved.
import mongoose from 'mongoose';

const IncidentReportSchema = new mongoose.Schema(
  {
    // The event this report belongs to. Triage is scoped per event.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Who filed it — optional so anonymous reports carry no reporter at all.
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Broad bucket so organizers can route the report to the right responder.
    category: {
      type: String,
      enum: ['harassment', 'safety', 'accessibility', 'other'],
      default: 'other'
    },
    // What happened, in the reporter's own words.
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    // Where it happened (room, hallway, venue) — optional.
    location: { type: String, default: '', trim: true, maxlength: 200 },
    // Triage lifecycle, moved by organizers as they work the queue.
    status: {
      type: String,
      enum: ['open', 'reviewing', 'resolved'],
      default: 'open'
    },
    // Whether the reporter chose to stay anonymous. When true, `reporter` is null.
    anonymous: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary triage read path: an event's reports, newest first.
IncidentReportSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('IncidentReport', IncidentReportSchema);
