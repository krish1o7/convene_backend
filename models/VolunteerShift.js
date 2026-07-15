// ===== CONVENE BACKEND: models/VolunteerShift.js =====
// A volunteer / staff shift inside an event — a time-boxed task that attendees
// can sign up to help with (registration desk, room monitor, A/V support, etc.).
// Each shift has a role and location, a start time and duration, and a capacity
// cap. `signedUp` is a toggleable set of users, so each person counts exactly
// once and "did I sign up?" is a cheap membership test; the route derives the
// signed-up count and spots-left from it.
import mongoose from 'mongoose';

const VolunteerShiftSchema = new mongoose.Schema(
  {
    // The event this shift belongs to (shifts are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Short headline for the shift (e.g. "Registration Desk — Morning").
    title: { type: String, required: true, trim: true, maxlength: 140 },
    // The kind of help needed (e.g. "Check-in", "A/V", "Room Monitor").
    role: { type: String, default: '', trim: true, maxlength: 80 },
    // Where the volunteer should report.
    location: { type: String, default: '', trim: true, maxlength: 120 },
    // When the shift starts.
    startTime: { type: Date, required: true, index: true },
    // How long the shift runs, in minutes.
    durationMin: { type: Number, default: 60, min: 1 },
    // Maximum number of volunteers this shift can take.
    capacity: { type: Number, default: 1, min: 1 },
    // The set of users who signed up, toggled on signup and counted for the badge.
    signedUp: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's shifts, earliest first.
VolunteerShiftSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('VolunteerShift', VolunteerShiftSchema);
