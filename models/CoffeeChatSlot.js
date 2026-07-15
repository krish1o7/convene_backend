// ===== CONVENE BACKEND: models/CoffeeChatSlot.js =====
// An informal 1:1 coffee chat slot during an event — lighter-weight than a formal
// meeting. An attendee (the host) offers a window around a topic at a location;
// another attendee claims the single open spot to take them up on it. A slot is
// a simple 1:1 pairing: `claimedBy` is null while the slot is open and is set to
// exactly one user once claimed. Claiming is enforced atomically in the route so
// two people can never grab the same open slot.
import mongoose from 'mongoose';

const CoffeeChatSlotSchema = new mongoose.Schema(
  {
    // The event this coffee chat belongs to (slots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee offering the chat.
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // What they'd like to chat about, e.g. "Career advice in HCI".
    topic: { type: String, required: true, trim: true, maxlength: 200 },
    // Where to meet, e.g. "Lobby café" or "Sponsor lounge".
    location: { type: String, default: '', trim: true, maxlength: 160 },
    // When the chat starts.
    startTime: { type: Date, required: true },
    // The attendee who claimed the slot, or null while it's still open. A non-null
    // value means the 1:1 is booked; the route only sets this atomically when the
    // slot is unclaimed, so the pairing can never be double-booked.
    claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

// The primary read path: an event's slots in chronological order.
CoffeeChatSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('CoffeeChatSlot', CoffeeChatSlotSchema);
