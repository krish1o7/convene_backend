// ===== CONVENE BACKEND: models/InterviewSlot.js =====
// A bookable interview / chat slot with a recruiter, drawn from the opportunity
// board for an event. Each slot is a fixed window of time offered by a named
// recruiter from a company for a specific role. A single attendee can hold a
// slot at a time: `bookedBy` is null while the slot is open, and is set to the
// attendee who claims it. Booking is enforced atomically in the route so a slot
// can never be double-booked, and only the holder may cancel their own booking.
import mongoose from 'mongoose';

const InterviewSlotSchema = new mongoose.Schema(
  {
    // The event this slot belongs to (slots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The recruiter offering the slot, e.g. "Dana Lopez".
    recruiterName: { type: String, required: true, trim: true, maxlength: 120 },
    // The company the recruiter represents, used to group slots in the UI.
    company: { type: String, required: true, trim: true, maxlength: 120 },
    // The role being discussed, e.g. "Senior iOS Engineer".
    role: { type: String, required: true, trim: true, maxlength: 160 },
    // When the slot starts.
    startTime: { type: Date, required: true },
    // How long the conversation runs, in minutes.
    durationMin: { type: Number, default: 20, min: 1 },
    // The single attendee holding the slot, or null while it's open. Set
    // atomically at book time and cleared on cancel.
    bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // An optional note from the recruiter (what to prepare, where to meet).
    note: { type: String, default: '', trim: true, maxlength: 400 }
  },
  { timestamps: true }
);

// The primary read path: an event's slots in chronological order.
InterviewSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('InterviewSlot', InterviewSlotSchema);
