// ===== CONVENE BACKEND: models/TranscriptLine.js =====
// A single line of a session's live transcript / running captions. As a talk
// proceeds, the host (or an automatic captioner acting on their behalf) appends
// lines here — each a short utterance attributed to a speaker, stamped with the
// moment it was spoken. Attendees read the lines back oldest-first to follow
// along or catch up, which is why every line carries its own timestamp rather
// than relying on insertion order alone.
import mongoose from 'mongoose';

const TranscriptLineSchema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Who said it — a plain display name (e.g. "Dr. Lee"), not a user ref, since
    // panelists and remote speakers may not have app accounts.
    speaker: { type: String, default: '', trim: true, maxlength: 120 },
    // The spoken text for this line.
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    // When this line was spoken. Defaults to now so a simple append "just works".
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// The primary read path: a session's lines, oldest first.
TranscriptLineSchema.index({ session: 1, ts: 1 });

export default mongoose.model('TranscriptLine', TranscriptLineSchema);
