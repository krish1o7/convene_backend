// ===== CONVENE BACKEND: models/VirtualStream.js =====
// A virtual-attendance stream for an event: a single session that remote
// attendees can watch online. Each stream records which session is being
// broadcast, the room it's coming from, when it starts, the URL to watch it,
// and whether it is currently live. The board is event-scoped and read by any
// attendee who has joined the event. Whether a stream is "live", "upcoming", or
// "ended" is derived in the route from server time (and the `live` flag), so the
// client never has to trust its own clock.
import mongoose from 'mongoose';

const VirtualStreamSchema = new mongoose.Schema(
  {
    // The event this stream belongs to (the hub is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The title of the session being broadcast.
    sessionTitle: { type: String, required: true, trim: true, maxlength: 200 },
    // The physical room the session originates from.
    room: { type: String, default: '', trim: true, maxlength: 120 },
    // When the broadcast starts.
    startTime: { type: Date, required: true },
    // Where remote attendees go to watch (illustrative in the demo).
    watchUrl: { type: String, default: '', trim: true, maxlength: 500 },
    // Organizer-set flag marking a stream as currently broadcasting.
    live: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: an event's streams ordered by start time, with the
// soonest/live surfaced first in the route after projection.
VirtualStreamSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('VirtualStream', VirtualStreamSchema);
