// ===== CONVENE BACKEND: models/LiveAttendance.js =====
// A live, opt-in presence marker: one record per (user, session) saying "I'm
// here right now". Attendees mark themselves present in a session; the route
// upserts so each person counts exactly once per session, and `ts` is refreshed
// on every mark so a "here now" count can be derived (or aged out) from it.
// Leaving simply deletes the record. Presence is event-scoped so a session's
// headcount only reflects people attending that event.
import mongoose from 'mongoose';

const LiveAttendanceSchema = new mongoose.Schema(
  {
    // The event this presence belongs to (denormalized for event-scoped queries).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session the user is present in.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // The attendee who marked present.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // When they last marked present — refreshed on every "here" so counts stay live.
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One presence record per (user, session) — marking present again upserts in place.
LiveAttendanceSchema.index({ session: 1, user: 1 }, { unique: true });
// The primary read path: an event's presence records grouped by session.
LiveAttendanceSchema.index({ event: 1, session: 1 });

export default mongoose.model('LiveAttendance', LiveAttendanceSchema);
