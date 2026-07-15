// ===== CONVENE BACKEND: models/SpeedNetSession.js =====
// A timed speed-networking session during an event — a scheduled window where
// attendees who've signed up are matched into a series of short 1:1 rounds. Each
// session has a start time, a per-round length (in minutes), and a fixed
// capacity. Attendees join by adding themselves to `participants`; that set is
// toggleable so each person counts exactly once and "did I join?" is a cheap
// membership test. Capacity is enforced at join time in the route, atomically.
import mongoose from 'mongoose';

const SpeedNetSessionSchema = new mongoose.Schema(
  {
    // The event this session belongs to (sessions are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Human-readable label, e.g. "Founders & Funders Speed Networking".
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // When the session starts.
    startTime: { type: Date, required: true },
    // How long each 1:1 round runs, in minutes.
    roundMinutes: { type: Number, default: 5, min: 1 },
    // How many people the session can hold.
    capacity: { type: Number, default: 20, min: 2 },
    // The set of users who've signed up. Toggled on join; counted for spots-left.
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's sessions in chronological order.
SpeedNetSessionSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('SpeedNetSession', SpeedNetSessionSchema);
