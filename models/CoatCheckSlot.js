// ===== CONVENE BACKEND: models/CoatCheckSlot.js =====
// A coat-check / bag-storage location at an event where an attendee can reserve a
// storage spot for their coat or bag. Each location lives at a physical spot in
// the venue, carries a human-readable label, and has a fixed capacity. Attendees
// reserve a spot by adding themselves to `reservedBy`; that set is toggleable so
// each person counts once and "did I reserve?" is a cheap membership test.
// Capacity is enforced at reserve time in the route. The route also derives a
// deterministic pickup ticket code from the user id + slot id for whoever holds a
// reservation, so no secret is stored on the document.
import mongoose from 'mongoose';

const CoatCheckSlotSchema = new mongoose.Schema(
  {
    // The event this coat-check location belongs to (locations are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Where the coat check physically is, e.g. "Main Lobby" or "West Wing Desk".
    location: { type: String, required: true, trim: true, maxlength: 120 },
    // Human-readable label for this storage area, e.g. "Coats — Rack A".
    label: { type: String, required: true, trim: true, maxlength: 160 },
    // How many coats/bags this location can hold.
    capacity: { type: Number, default: 20, min: 1 },
    // The set of users who've reserved a spot here. Toggled on reserve; counted
    // for spots-left and membership ("mine").
    reservedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's coat-check locations.
CoatCheckSlotSchema.index({ event: 1, createdAt: 1 });

export default mongoose.model('CoatCheckSlot', CoatCheckSlotSchema);
