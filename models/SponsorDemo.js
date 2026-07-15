// ===== CONVENE BACKEND: models/SponsorDemo.js =====
// A bookable product-demo slot run by a sponsor during an event — a scheduled
// window where a sponsor walks attendees through a specific product. Each demo
// belongs to a sponsor, names the product, and has a fixed capacity. Attendees
// book a seat by adding themselves to `bookedBy`; that set is toggleable so each
// person counts once and "did I book?" is a cheap membership test. Capacity is
// enforced at book time in the route via an atomic guard.
import mongoose from 'mongoose';

const SponsorDemoSchema = new mongoose.Schema(
  {
    // The event this demo belongs to (demos are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The sponsor running the demo — drives the grouping in the UI.
    sponsorName: { type: String, required: true, trim: true, maxlength: 160 },
    // The product being demoed, e.g. "Realtime Analytics Suite".
    product: { type: String, required: true, trim: true, maxlength: 160 },
    // A short blurb describing what the demo covers.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // When the demo starts.
    startTime: { type: Date, required: true },
    // How long it runs, in minutes.
    durationMin: { type: Number, default: 30, min: 1 },
    // How many seats the demo can hold.
    capacity: { type: Number, default: 10, min: 1 },
    // The set of users who've booked this demo. Toggled on book; counted for spots-left.
    bookedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's demos in chronological order.
SponsorDemoSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('SponsorDemo', SponsorDemoSchema);
