// ===== CONVENE BACKEND: models/ShuttleRoute.js =====
// A complimentary venue shuttle route for an event — the bus line that ferries
// attendees between two points (e.g. a host hotel and the conference center),
// with the intermediate stops it makes and the times it departs. `departures`
// is a list of timestamps for the day; the route layer computes the "next"
// departure relative to server time so the card always surfaces when the next
// bus leaves. `note` carries any rider guidance (frequency, accessibility, etc.).
import mongoose from 'mongoose';

const ShuttleRouteSchema = new mongoose.Schema(
  {
    // The event this shuttle route belongs to (routes are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Display name for the line (e.g. "Hotel Loop", "Airport Express").
    name: { type: String, required: true, trim: true, maxlength: 140 },
    // Origin of the route.
    from: { type: String, required: true, trim: true, maxlength: 160 },
    // Destination of the route.
    to: { type: String, required: true, trim: true, maxlength: 160 },
    // Ordered intermediate stops the shuttle calls at between `from` and `to`.
    stops: [{ type: String, trim: true, maxlength: 160 }],
    // The set of departure timestamps for the route (one per scheduled run).
    departures: [{ type: Date }],
    // Optional rider note (frequency, accessibility, what to bring, etc.).
    note: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// The primary read path: an event's routes, in a stable created order.
ShuttleRouteSchema.index({ event: 1, createdAt: 1 });

export default mongoose.model('ShuttleRoute', ShuttleRouteSchema);
