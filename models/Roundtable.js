// ===== CONVENE BACKEND: models/Roundtable.js =====
// An organizer-scheduled topic roundtable during an event — a small, seated
// discussion around a fixed topic, hosted by a named facilitator, in a specific
// location and time window. Distinct from attendee-proposed Birds-of-a-Feather:
// these are curated and capped. Attendees claim a seat by adding themselves to
// `seats`; that set is toggleable so each person counts once and "did I join?"
// is a cheap membership test. Capacity is enforced at join time in the route.
import mongoose from 'mongoose';

const RoundtableSchema = new mongoose.Schema(
  {
    // The event this roundtable belongs to (roundtables are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The discussion topic, e.g. "Scaling ML inference on the edge".
    topic: { type: String, required: true, trim: true, maxlength: 200 },
    // The facilitator's name, recorded as a free-form string (not a User ref) so
    // organizers can list external or guest hosts.
    host: { type: String, default: '', trim: true, maxlength: 120 },
    // Where it happens, e.g. "Table 7" or "Mezzanine Lounge".
    location: { type: String, default: '', trim: true, maxlength: 120 },
    // When the roundtable starts.
    startTime: { type: Date, required: true },
    // How many seats the table can hold.
    capacity: { type: Number, default: 8, min: 1 },
    // The set of users who've claimed a seat. Toggled on join; counted for spots-left.
    seats: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's roundtables in chronological order.
RoundtableSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('Roundtable', RoundtableSchema);
