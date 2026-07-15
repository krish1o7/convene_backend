// ===== CONVENE BACKEND: models/Event.js =====
import mongoose from 'mongoose';

const EventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    // Short code attendees enter to join "this event".
    joinCode: { type: String, index: true },
    description: { type: String, default: '' },
    mode: { type: String, enum: ['in_person', 'virtual', 'hybrid'], default: 'in_person' },
    locationName: { type: String, default: '' },
    timezone: { type: String, default: 'UTC' },
    startDate: Date,
    endDate: Date
  },
  { timestamps: true }
);

export default mongoose.model('Event', EventSchema);
