// ===== CONVENE BACKEND: models/SessionReplay.js =====
// A recorded session in the on-demand replay library for an event — distinct from
// the live Virtual Hub. Each replay is the catalog entry (title, speaker, runtime,
// a video URL, and a short thumbnail label used to render a placeholder tile).
// Per-user watch progress is tracked separately in SessionReplayProgress so the
// catalog itself stays shared and read-only for attendees.
import mongoose from 'mongoose';

const SessionReplaySchema = new mongoose.Schema(
  {
    // The event this replay belongs to (the library is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The recorded session's title.
    sessionTitle: { type: String, required: true, trim: true, maxlength: 200 },
    // Who gave the talk.
    speakerName: { type: String, required: true, trim: true, maxlength: 160 },
    // Runtime of the recording, in minutes.
    durationMin: { type: Number, default: 30, min: 1 },
    // Where the recording streams from.
    videoUrl: { type: String, required: true, trim: true, maxlength: 600 },
    // A short label used to render a placeholder thumbnail tile in the UI.
    thumbnailLabel: { type: String, default: '', trim: true, maxlength: 80 }
  },
  { timestamps: true }
);

// The primary read path: an event's replays, newest first.
SessionReplaySchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('SessionReplay', SessionReplaySchema);
