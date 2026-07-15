// ===== CONVENE BACKEND: models/GroupPhotoSlot.js =====
// A scheduled group-photo slot during an event — a planned moment where attendees
// gather at a spot for a photo (the conference group shot, a track photo, a
// first-timers' photo). Each slot has a fixed capacity; attendees reserve a place
// by adding themselves to `reservedBy`, a toggleable set so each person counts
// once and "did I reserve?" is a cheap membership test. Capacity is enforced at
// reserve time in the route.
import mongoose from 'mongoose';

const GroupPhotoSlotSchema = new mongoose.Schema(
  {
    // The event this photo slot belongs to (slots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Human-readable label, e.g. "Conference Group Photo".
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // Where the group gathers, e.g. "Main Staircase" or "Atrium".
    location: { type: String, default: '', trim: true, maxlength: 120 },
    // When the photo is taken.
    startTime: { type: Date, required: true },
    // How many people the shot can hold.
    capacity: { type: Number, default: 30, min: 1 },
    // The set of users who've reserved a spot. Toggled on reserve; counted for spots-left.
    reservedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's photo slots in chronological order.
GroupPhotoSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('GroupPhotoSlot', GroupPhotoSlotSchema);
