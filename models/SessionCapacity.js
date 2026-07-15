// ===== CONVENE BACKEND: models/SessionCapacity.js =====
// Room capacity and waitlist for a popular session. Each row ties a Session to a
// hard headcount cap: `registered` holds the confirmed attendees (truncated to
// `capacity`), and `waitlist` holds the overflow in arrival order. Joining a full
// session lands you on the waitlist; when a registered attendee leaves, the first
// waitlisted user is promoted into the freed seat and notified. Both lists are
// toggleable sets so each user appears at most once across the two.
import mongoose from 'mongoose';

const SessionCapacitySchema = new mongoose.Schema(
  {
    // The session this capacity row governs. One row per session.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, unique: true },
    // The owning event, for scoping the waitlist list to an event.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Hard cap on confirmed attendees. Once `registered` hits this, joins waitlist.
    capacity: { type: Number, required: true, min: 0 },
    // Confirmed attendees, in registration order. Never longer than `capacity`.
    registered: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // Overflow attendees waiting for a seat, in arrival order (FIFO promotion).
    waitlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: all capacity rows for an event.
SessionCapacitySchema.index({ event: 1 });

export default mongoose.model('SessionCapacity', SessionCapacitySchema);
