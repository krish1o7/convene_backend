// ===== CONVENE BACKEND: models/FamilyService.js =====
// A family & childcare service offered during an event — a place or activity that
// helps attendees who are caring for children take part fully. Services come in a
// few kinds (supervised childcare, a nursing room, a quiet family room, a kids
// activity, or stroller parking) and are grouped by that kind in the UI. Some
// services are simply informational (a nursing room you walk into); others are
// `bookable` with a fixed capacity and a start time, where attendees reserve a
// spot by adding themselves to `bookedBy`. That set is toggleable so each person
// counts once and "did I book?" is a cheap membership test; capacity is enforced
// at book time in the route.
import mongoose from 'mongoose';

const FamilyServiceSchema = new mongoose.Schema(
  {
    // The event this service belongs to (services are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The flavour of service — drives the iconography and grouping in the UI.
    kind: {
      type: String,
      enum: ['childcare', 'nursing_room', 'family_room', 'kids_activity', 'stroller_parking'],
      default: 'family_room'
    },
    // Human-readable label, e.g. "Drop-in Childcare" or "Toddler Story Hour".
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // A short blurb describing what's on offer.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Where it happens, e.g. "Room 110" or "Lower Lobby".
    location: { type: String, default: '', trim: true, maxlength: 160 },
    // When it's available, free-form, e.g. "9:00 AM – 5:00 PM daily".
    hours: { type: String, default: '', trim: true, maxlength: 160 },
    // Whether attendees reserve a spot (vs. just walk-in / informational).
    bookable: { type: Boolean, default: false },
    // When a bookable session starts (optional; informational services omit it).
    startTime: { type: Date },
    // How many people a bookable service can hold.
    capacity: { type: Number, default: 1, min: 1 },
    // The set of users who've booked this service. Toggled on book; counted for spots-left.
    bookedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's services, grouped by kind in the route.
FamilyServiceSchema.index({ event: 1, kind: 1, startTime: 1 });

export default mongoose.model('FamilyService', FamilyServiceSchema);
