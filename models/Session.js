// ===== CONVENE BACKEND: models/Session.js =====
import mongoose from 'mongoose';

const SessionSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    title: { type: String, required: true },
    abstract: { type: String, default: '' },
    track: { type: String, default: '' },
    room: { type: String, default: '' },
    speakers: { type: [String], default: [] },
    // Tags are matched against a user's interests for recommendations.
    tags: { type: [String], default: [] },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('Session', SessionSchema);
