// ===== CONVENE BACKEND: models/WellnessSlot.js =====
// A bookable wellness / quiet-room slot during an event — a scheduled window in a
// specific room for decompressing or recharging. Slots come in a few kinds (a
// silent quiet room, a guided meditation, a yoga session, or a nursing room) and
// each has a fixed capacity. Attendees book a spot by adding themselves to
// `bookedBy`; that set is toggleable so each person counts once and "did I book?"
// is a cheap membership test. Capacity is enforced at book time in the route.
import mongoose from 'mongoose';

const WellnessSlotSchema = new mongoose.Schema(
  {
    // The event this slot belongs to (slots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The flavour of session — drives the iconography and grouping in the UI.
    kind: {
      type: String,
      enum: ['quiet_room', 'meditation', 'yoga', 'nursing_room'],
      default: 'quiet_room'
    },
    // Human-readable label, e.g. "Morning Guided Meditation".
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // Where it happens, e.g. "Room 204" or "Wellness Suite".
    room: { type: String, default: '', trim: true, maxlength: 120 },
    // When the slot starts.
    startTime: { type: Date, required: true },
    // How long it runs, in minutes.
    durationMin: { type: Number, default: 30, min: 1 },
    // How many people the slot can hold.
    capacity: { type: Number, default: 1, min: 1 },
    // The set of users who've booked this slot. Toggled on book; counted for spots-left.
    bookedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's slots in chronological order.
WellnessSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('WellnessSlot', WellnessSlotSchema);
