// ===== CONVENE BACKEND: models/PulseResponse.js =====
// Daily Pulse — a single attendee's one-tap sentiment for an event on a given
// day (distinct from structured Surveys). Each document is one user's response
// for one calendar day: a required mood (1–5) and an optional NPS score (0–10).
// There is at most one response per user per event per day — the route upserts,
// so re-tapping just overwrites today's answer rather than piling up duplicates.
// `day` is stored as a plain 'YYYY-MM-DD' string so a day's responses group
// cleanly regardless of the reader's timezone.
import mongoose from 'mongoose';

const PulseResponseSchema = new mongoose.Schema(
  {
    // The attendee who gave this pulse.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this pulse is about (the pulse is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The calendar day, as 'YYYY-MM-DD'. Used to scope "today" and to upsert one
    // response per user per day.
    day: { type: String, required: true },
    // How the conference feels today, 1 (rough) to 5 (great).
    mood: { type: Number, required: true, min: 1, max: 5 },
    // How likely to recommend, 0 to 10. Optional — null when the attendee
    // answered the mood but skipped NPS.
    nps: { type: Number, min: 0, max: 10, default: null }
  },
  { timestamps: true }
);

// At most one response per user per event per day; also the upsert key.
PulseResponseSchema.index({ user: 1, event: 1, day: 1 }, { unique: true });

export default mongoose.model('PulseResponse', PulseResponseSchema);
