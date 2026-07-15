// ===== CONVENE BACKEND: models/Poster.js =====
// Posters & demos: the physical-hall counterpart to sessions. The validated pain
// is that attendees can't tell *which board* to walk to or *which work* matches
// their interests, so we carry a board number, tags, and an optional session link.
import mongoose from 'mongoose';

const PosterSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    title: { type: String, required: true },
    authors: { type: [String], default: [] },
    abstract: { type: String, default: '' },
    // The physical board the poster is pinned to (e.g. "P-42"). Drives wayfinding.
    boardNumber: { type: String, default: '' },
    // Tags are matched against a user's interests for filtering/recommendations.
    tags: { type: [String], default: [] },
    // Optional link to a scheduled poster/demo session.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' }
  },
  { timestamps: true }
);

export default mongoose.model('Poster', PosterSchema);
