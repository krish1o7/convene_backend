// ===== CONVENE BACKEND: models/SessionCheckin.js =====
// A verified attendance record: one row per (user, session) marking that the
// user physically checked into that session. This is distinct from the
// event/badge check-in (which says "I'm at the conference"); a SessionCheckin
// says "I was in the room for this talk". A user can only check into a session
// once, so the (user, session) pair is unique and the POST route upserts —
// making check-in idempotent. The event is denormalized onto the row so we can
// count a user's attendance across an event and authorize against the event's
// membership without re-loading each session.
import mongoose from 'mongoose';

const SessionCheckinSchema = new mongoose.Schema(
  {
    // The attendee who checked in.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the session belongs to (denormalized for attendance counts and
    // membership authorization).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The specific session that was attended.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // When the check-in was recorded (server time).
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One check-in per (user, session): re-checking-in is a no-op upsert, which
// keeps POST idempotent and prevents double-counting attendance.
SessionCheckinSchema.index({ user: 1, session: 1 }, { unique: true });

// The attendance-count read path: a user's check-ins within an event.
SessionCheckinSchema.index({ user: 1, event: 1 });

export default mongoose.model('SessionCheckin', SessionCheckinSchema);
