// ===== CONVENE BACKEND: models/MentorshipFeedback.js =====
// A private reflection on a mentorship session an attendee had during an event —
// the companion to the Mentorship Matching domain. After meeting a mentor, the
// attendee rates the session (1-5 stars), flags whether it was helpful, and jots
// a private note for their own records. Each entry is owner-private: only the
// user who wrote it can read it back, so it never surfaces to the mentor or other
// attendees. Entries are event-scoped so a user's reflections stay grouped by the
// conference they happened at.
import mongoose from 'mongoose';

const MentorshipFeedbackSchema = new mongoose.Schema(
  {
    // The attendee who wrote this reflection. Owner-private: only they can read it.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the mentorship session happened at (entries are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The mentor's name, as the attendee remembers it (free-form, not a ref —
    // the mentor need not be a registered user of the app).
    mentorName: { type: String, required: true, trim: true, maxlength: 160 },
    // How the session went, on a 1-5 scale.
    rating: { type: Number, required: true, min: 1, max: 5 },
    // Whether the attendee found the session helpful overall.
    helpful: { type: Boolean, default: true },
    // A private note — what was discussed, takeaways, follow-ups to remember.
    notes: { type: String, default: '', trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

// The primary read path: a user's own reflections for an event, newest first.
MentorshipFeedbackSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('MentorshipFeedback', MentorshipFeedbackSchema);
