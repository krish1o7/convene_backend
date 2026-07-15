// ===== CONVENE BACKEND: models/ExhibitorAppointment.js =====
// A 1:1 appointment an attendee requests with a sponsor/exhibitor at their booth
// during an event — distinct from the fixed, scheduled Sponsor Demo slots. The
// attendee names the sponsor/exhibitor, proposes a preferred time, and says what
// they want to talk about. Each request is owner-scoped: the attendee who created
// it sees their own. A sponsor or organizer could later manage it, moving it
// through a lightweight lifecycle (requested → confirmed/declined).
import mongoose from 'mongoose';

const ExhibitorAppointmentSchema = new mongoose.Schema(
  {
    // The event this appointment is scoped to (booths live within an event).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who requested the appointment. Owner of the record.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The sponsor/exhibitor the attendee wants to meet, by booth/company name.
    sponsorName: { type: String, required: true, trim: true, maxlength: 160 },
    // When the attendee would like to meet.
    preferredTime: { type: Date, required: true },
    // What the attendee wants to discuss at the booth.
    topic: { type: String, required: true, trim: true, maxlength: 600 },
    // The lifecycle status, advanced by the sponsor/organizer.
    status: {
      type: String,
      enum: ['requested', 'confirmed', 'declined'],
      default: 'requested'
    }
  },
  { timestamps: true }
);

// The primary read path: an attendee's own requests for an event, newest first.
ExhibitorAppointmentSchema.index({ event: 1, user: 1, createdAt: -1 });

export default mongoose.model('ExhibitorAppointment', ExhibitorAppointmentSchema);
