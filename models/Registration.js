// ===== CONVENE BACKEND: models/Registration.js =====
// An attendee's registration for an event. The unique short `code` is what the
// digital badge encodes as a QR; organizers scan/type it to flip status to
// checked_in. One registration per (user, event) — enforced by a unique index.
import mongoose from 'mongoose';

const RegistrationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    ticketType: { type: String, default: 'General' },
    status: {
      type: String,
      enum: ['registered', 'checked_in', 'cancelled'],
      default: 'registered'
    },
    checkedInAt: Date,
    // Short, human-typable, unique badge code (the QR payload).
    code: { type: String, unique: true, index: true }
  },
  { timestamps: true }
);

// One registration per attendee per event.
RegistrationSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('Registration', RegistrationSchema);
