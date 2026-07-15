// ===== CONVENE BACKEND: models/NetworkingZone.js =====
// A networking zone is a physical spot at an event's venue where attendees
// gather to mingle — a coffee bar, a lounge, a poster aisle, a sponsor hall.
// Zones are event-scoped and authored as part of the venue setup; the live
// "busyness" shown to attendees is NOT stored here. Instead the heatmap route
// derives an indicative busyness from a stable hash of the zone id combined
// with the current hour, so the board feels alive and refreshable without any
// real sensor data (and without non-deterministic Math.random in handlers).
import mongoose from 'mongoose';

const NetworkingZoneSchema = new mongoose.Schema(
  {
    // The event this zone belongs to (the heatmap is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The display name of the zone, e.g. "Atrium Coffee Bar".
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Where in the venue the zone is, e.g. "Level 2, West Wing".
    location: { type: String, default: '', trim: true, maxlength: 160 },
    // A soft hint of how many people the zone comfortably holds. Used only to
    // scale the indicative busyness, never enforced as a hard capacity.
    capacityHint: { type: Number, default: 40, min: 1 }
  },
  { timestamps: true }
);

// The primary read path: a venue's zones for an event, in authoring order.
NetworkingZoneSchema.index({ event: 1, createdAt: 1 });

export default mongoose.model('NetworkingZone', NetworkingZoneSchema);
