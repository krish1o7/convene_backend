// ===== CONVENE BACKEND: models/InfoPage.js =====
// A single "info page" of practical, read-mostly guidance for attendees:
// getting to the venue, navigating the building, where to eat, and general
// know-before-you-go notes. Pages are grouped by `category` and ordered within
// each group by `order`, so organizers control both the bucket and the sequence.
import mongoose from 'mongoose';

const InfoPageSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    title: { type: String, required: true },
    // SF Symbol name the iOS client renders beside the title.
    icon: { type: String, default: 'info.circle' },
    body: { type: String, default: '' },
    category: { type: String, enum: ['travel', 'venue', 'food', 'general'], default: 'general' },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export default mongoose.model('InfoPage', InfoPageSchema);
