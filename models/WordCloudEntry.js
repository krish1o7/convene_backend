// ===== CONVENE BACKEND: models/WordCloudEntry.js =====
// One attendee's single-word response to a session's live word-cloud prompt.
// The cloud is per (event, session): everyone submits a single word, and the
// route aggregates those words into a [{ word, count }] frequency list rendered
// at sizes scaled by count. Each user contributes exactly one word per session —
// re-submitting replaces their previous word in place (an upsert on the unique
// (session, user) pair) so the cloud always reflects each person's latest word
// and counts each person once. Words are stored lowercased + trimmed so casing
// and stray whitespace fold together ("AI" and "ai " are the same word).
import mongoose from 'mongoose';

const WordCloudEntrySchema = new mongoose.Schema(
  {
    // The event this word belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session whose prompt this word answers — the cloud is per session.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // The attendee who submitted it. One word per user per session.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The submitted word, normalized to lowercase + trimmed so casing and
    // whitespace fold together when aggregating the cloud.
    word: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 }
  },
  { timestamps: true }
);

// One word per (session, user) — re-submitting upserts in place.
WordCloudEntrySchema.index({ session: 1, user: 1 }, { unique: true });
// The aggregation read path: all of a session's words.
WordCloudEntrySchema.index({ event: 1, session: 1 });

export default mongoose.model('WordCloudEntry', WordCloudEntrySchema);
