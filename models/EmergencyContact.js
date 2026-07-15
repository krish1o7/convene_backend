// ===== CONVENE BACKEND: models/EmergencyContact.js =====
// A single emergency / safety quick-reference contact for an event — a calm,
// read-mostly directory distinct from the Code-of-Conduct incident reporting
// flow. Each contact is scoped to one event and tagged with a `kind` so the
// client can group and icon them (medical, security, fire, first-aid, on-site
// pharmacy, accessibility support). Beyond the name, contacts carry an optional
// human detail line, a tappable phone number, a physical location, and staffed
// hours. Organizers maintain the list; attendees only read it.
import mongoose from 'mongoose';

const EmergencyContactSchema = new mongoose.Schema(
  {
    // The event this contact belongs to (the directory is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // What kind of help this is, used by the client to group and icon contacts.
    kind: {
      type: String,
      enum: ['medical', 'security', 'fire', 'firstaid', 'pharmacy', 'accessibility'],
      default: 'medical'
    },
    // The contact's display name (e.g. "On-site Medical Desk").
    name: { type: String, required: true, trim: true, maxlength: 200 },
    // An optional human-readable detail line (e.g. "Ask for the duty nurse").
    detail: { type: String, default: '', trim: true, maxlength: 600 },
    // A tappable phone number, surfaced as a tel: link in the app.
    phone: { type: String, default: '', trim: true, maxlength: 60 },
    // Where to find this contact in the venue.
    location: { type: String, default: '', trim: true, maxlength: 200 },
    // When this contact is staffed / reachable.
    hours: { type: String, default: '', trim: true, maxlength: 200 }
  },
  { timestamps: true }
);

// The primary read path: an event's contacts, grouped/sorted by kind in the
// route after projection.
EmergencyContactSchema.index({ event: 1, kind: 1 });

export default mongoose.model('EmergencyContact', EmergencyContactSchema);
