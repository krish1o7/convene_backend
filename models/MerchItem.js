// ===== CONVENE BACKEND: models/MerchItem.js =====
// A piece of conference merchandise an attendee can reserve to pick up — and pay
// for — at the merch booth (there is no real payment in-app, just a reservation
// that holds one unit of stock). Each item is event-scoped, has a display price
// label and an optional set of sizes, a finite `stock`, and a `reservedBy` list
// pairing each user with the size they chose. A user may hold at most one
// reservation per item; reserving decrements available stock and is enforced
// atomically at reserve time in the route so an item can't be over-reserved.
import mongoose from 'mongoose';

const MerchReservationSchema = new mongoose.Schema(
  {
    // Who holds this reservation.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The size they picked (empty when the item has no sizes).
    size: { type: String, default: '', trim: true, maxlength: 24 }
  },
  { _id: false }
);

const MerchItemSchema = new mongoose.Schema(
  {
    // The event this merch item belongs to (the store is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The product name, e.g. "Conference T-Shirt".
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // A short blurb describing the item.
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Display-only price, e.g. "$25" — paid for at the booth, never charged here.
    priceLabel: { type: String, default: '', trim: true, maxlength: 24 },
    // The available sizes, e.g. ["S", "M", "L"]. Empty when the item is one-size.
    sizes: [{ type: String, trim: true, maxlength: 24 }],
    // How many units exist in total. Remaining stock is stock minus reservations.
    stock: { type: Number, default: 0, min: 0 },
    // The set of reservations, each pairing a user with their chosen size. A user
    // appears at most once; the array length is the count of held units.
    reservedBy: [MerchReservationSchema]
  },
  { timestamps: true }
);

// The primary read path: an event's merch items, newest first.
MerchItemSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('MerchItem', MerchItemSchema);
