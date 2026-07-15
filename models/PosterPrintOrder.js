// ===== CONVENE BACKEND: models/PosterPrintOrder.js =====
// An on-site poster printing order placed by an attendee for an event. Each order
// is owner-scoped (it belongs to a single user + event): the attendee who placed
// it can see it, while organizers running the print shop can see every order for
// the event and advance its status. An order captures what to print (title), the
// paper size and finish, an optional note for the print shop, and moves through a
// lightweight pickup lifecycle (submitted → printing → ready → collected).
import mongoose from 'mongoose';

const PosterPrintOrderSchema = new mongoose.Schema(
  {
    // The attendee who placed this order — reads are restricted to them (and to
    // organizers of the event running the print shop).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this order belongs to (the print shop is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The poster title / label, so the shop and attendee can identify the print.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // The paper size to print at.
    size: { type: String, enum: ['A0', 'A1', 'A2'], default: 'A0' },
    // The paper finish.
    finish: { type: String, enum: ['matte', 'glossy'], default: 'matte' },
    // The pickup lifecycle status, advanced by organizers.
    status: {
      type: String,
      enum: ['submitted', 'printing', 'ready', 'collected'],
      default: 'submitted'
    },
    // Optional free-form instructions for the print shop.
    note: { type: String, trim: true, maxlength: 600, default: '' }
  },
  { timestamps: true }
);

// The primary read path: a user's orders within an event, newest first.
PosterPrintOrderSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('PosterPrintOrder', PosterPrintOrderSchema);
