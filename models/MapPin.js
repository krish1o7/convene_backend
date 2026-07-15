// ===== CONVENE BACKEND: models/MapPin.js =====
// A personal, owner-private pin an attendee drops on the venue — a quick way to
// remember "my seat", "great coffee here", or "meet Sam at this spot". Pins are
// owner-scoped (each belongs to a single user + event); only the attendee who
// dropped a pin can see, edit, or remove it. A pin carries a short label, an
// optional area name (e.g. "Hall B", "3rd floor"), a free-form note, and a kind
// that drives the iconography in the list.
import mongoose from 'mongoose';

const MapPinSchema = new mongoose.Schema(
  {
    // The attendee who dropped this pin — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this pin belongs to (pins are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Short label for the pin, e.g. "My seat" or "Great coffee".
    label: { type: String, required: true, trim: true, maxlength: 120 },
    // Optional venue area / location hint, e.g. "Hall B" or "Mezzanine".
    area: { type: String, trim: true, default: '', maxlength: 120 },
    // Optional free-form note with more detail.
    note: { type: String, trim: true, default: '', maxlength: 600 },
    // The kind of pin — drives the icon and colour in the list.
    kind: {
      type: String,
      enum: ['seat', 'food', 'meeting', 'interesting', 'other'],
      default: 'other'
    }
  },
  { timestamps: true }
);

// The primary read path: a user's pins within an event, newest first.
MapPinSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('MapPin', MapPinSchema);
