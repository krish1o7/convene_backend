// ===== CONVENE BACKEND: models/SensorySpace.js =====
// A sensory-friendly profile of one physical space at an event, for
// neurodivergent attendees planning where to go. Each space is rated on three
// independent axes — how loud it is (noiseLevel), how bright it is (lighting),
// and how busy it gets (crowding) — plus a free-form note that can carry
// quiet-route tips ("enter via the east door to skip the main hall"). Spaces are
// event-scoped and authored by organizers; attendees read them to find calm
// corners and avoid overwhelming areas.
import mongoose from 'mongoose';

const SensorySpaceSchema = new mongoose.Schema(
  {
    // The event this space belongs to (the guide is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // A short human name for the space ("Main Auditorium", "Quiet Lounge").
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Where to find it (floor, wing, room number, landmark).
    location: { type: String, default: '', trim: true, maxlength: 200 },
    // How loud the space typically is.
    noiseLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    // How bright the lighting is.
    lighting: {
      type: String,
      enum: ['dim', 'moderate', 'bright'],
      default: 'moderate'
    },
    // How crowded the space tends to get.
    crowding: {
      type: String,
      enum: ['quiet', 'moderate', 'busy'],
      default: 'moderate'
    },
    // Free-form sensory tips: quiet routes, calmer times, what to expect.
    note: { type: String, default: '', trim: true, maxlength: 600 }
  },
  { timestamps: true }
);

// The primary read path: an event's spaces, calmest first is applied in the
// route after projection; index supports the event scope and stable ordering.
SensorySpaceSchema.index({ event: 1, name: 1 });

export default mongoose.model('SensorySpace', SensorySpaceSchema);
