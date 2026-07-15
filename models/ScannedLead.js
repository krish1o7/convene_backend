// ===== CONVENE BACKEND: models/ScannedLead.js =====
// A lead a sponsor rep captures at their booth — a demo sponsor tool, distinct
// from the attendee-side consent lead capture. Each lead is owner-scoped to the
// rep who recorded it (only that rep ever reads it back) and is event-scoped so a
// rep's booth pipeline is partitioned per conference. A lead records the person
// the rep met (name + company), how warm the conversation felt (a heat enum),
// and a free-form note for follow-up context.
import mongoose from 'mongoose';

const ScannedLeadSchema = new mongoose.Schema(
  {
    // The event whose booth this lead was captured at (leads are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The sponsor rep who recorded the lead. Owner-scoped: only this user reads it.
    repUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The attendee the rep met at the booth.
    attendeeName: { type: String, required: true, trim: true, maxlength: 120 },
    // The attendee's company / affiliation (optional).
    company: { type: String, default: '', trim: true, maxlength: 160 },
    // How warm the conversation felt — drives prioritization of follow-up.
    interest: {
      type: String,
      enum: ['hot', 'warm', 'cold'],
      default: 'warm'
    },
    // Free-form follow-up note (what was discussed, next steps).
    note: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// The primary read path: a rep's leads for an event, newest first.
ScannedLeadSchema.index({ event: 1, repUser: 1, createdAt: -1 });

export default mongoose.model('ScannedLead', ScannedLeadSchema);
