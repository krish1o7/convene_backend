// ===== CONVENE BACKEND: models/LostItem.js =====
// A lost-and-found entry for an event: either something an attendee LOST and
// hopes to recover, or something they FOUND and want to return. Each item is
// owned by its reporter (so only they can resolve it) and scoped to one event.
// Items start `open` and are marked `resolved` once reunited with their owner.
import mongoose from 'mongoose';

const LostItemSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    kind: {
      type: String,
      enum: ['lost', 'found'],
      default: 'lost',
      index: true
    },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    location: { type: String, default: '' },
    status: {
      type: String,
      enum: ['open', 'resolved'],
      default: 'open',
      index: true
    }
  },
  { timestamps: true }
);

export default mongoose.model('LostItem', LostItemSchema);
