// ===== CONVENE BACKEND: models/ItineraryItem.js =====
// A single entry in a user's personal travel itinerary for an event. Each item is
// a moment in the trip — a flight, a hotel check-in, a transport leg, or a custom
// reminder — anchored to a `time` so the iOS client can render the plan as an
// ordered timeline. Items are always private to their owner.
import mongoose from 'mongoose';

const ItineraryItemSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    kind: {
      type: String,
      enum: ['flight', 'hotel', 'transport', 'custom'],
      required: true
    },
    title: { type: String, required: true },
    detail: { type: String, default: '' },
    time: { type: Date, required: true }
  },
  { timestamps: true }
);

// The timeline is queried per (user, event) ordered by time — index accordingly.
ItineraryItemSchema.index({ user: 1, event: 1, time: 1 });

export default mongoose.model('ItineraryItem', ItineraryItemSchema);
