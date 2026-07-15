// ===== CONVENE BACKEND: models/AppFeedback.js =====
// Feedback about the Convene app itself — a bug report, a feature idea, or a note
// of praise — distinct from the in-event Suggestion Box (which is about the
// conference). Each piece of feedback is owner-private: only its author reads it
// back. It's tied to the event the user was in when they sent it (for context),
// records which `area` of the app it's about, and carries a lightweight triage
// status the app team advances (new → seen → resolved).
import mongoose from 'mongoose';

const AppFeedbackSchema = new mongoose.Schema(
  {
    // The author of the feedback. Owner-private: only this user can read it back.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the user was in when they submitted (for the app team's context).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // What kind of feedback this is.
    kind: {
      type: String,
      enum: ['bug', 'idea', 'praise'],
      default: 'idea'
    },
    // Which part of the app it's about (free-form, e.g. "Schedule", "Map").
    area: { type: String, trim: true, default: '', maxlength: 80 },
    // The free-form report or note.
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    // Triage status, advanced by the app team.
    status: {
      type: String,
      enum: ['new', 'seen', 'resolved'],
      default: 'new'
    }
  },
  { timestamps: true }
);

// The primary read path: a user's own feedback for an event, newest first.
AppFeedbackSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('AppFeedback', AppFeedbackSchema);
