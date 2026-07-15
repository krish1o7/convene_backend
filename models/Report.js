// ===== CONVENE BACKEND: models/Report.js =====
// A trust-and-safety report filed by one attendee against some piece of content
// or another person. We keep the target deliberately generic — a string type
// plus a string id — so the same pipeline handles users, messages, posts and
// sessions without a separate table per surface. Reports start `open` and an
// organizer moves them to `reviewed`; we never auto-delete, because the record
// of what was reported (and that it was looked at) is the point.
import mongoose from 'mongoose';

const ReportSchema = new mongoose.Schema(
  {
    // Who raised the concern. Indexed so a person can see their own reports
    // and so we can spot a single reporter flagging everything.
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // Scopes the report to a conference so organizers only triage their own.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },

    // What kind of thing is being reported. The id below is interpreted in the
    // context of this type (a User _id, a Message _id, a post id, a Session _id).
    targetType: {
      type: String,
      enum: ['user', 'message', 'post', 'session'],
      required: true
    },

    // Opaque identifier of the reported thing. Kept as a String so a client can
    // report content that doesn't live in Mongo (e.g. a synthetic post id).
    targetId: { type: String, required: true },

    // The attendee's own words. Required — a report with no reason is noise.
    reason: { type: String, required: true, trim: true },

    // Triage state. `open` until an organizer acknowledges it.
    status: {
      type: String,
      enum: ['open', 'reviewed'],
      default: 'open',
      index: true
    }
  },
  { timestamps: true }
);

export default mongoose.model('Report', ReportSchema);
