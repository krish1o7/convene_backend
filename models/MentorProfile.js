// ===== CONVENE BACKEND: models/MentorProfile.js =====
// A per-attendee, per-event mentorship profile — distinct from general
// networking. Each person declares whether they want to mentor, be mentored, or
// both, plus the topics they care about and a short bio. Mentors advertise a
// `capacity` (how many mentees they can take). When a mentee requests a mentor,
// the mentee's id is pushed onto the mentor's `menteeOf` set, so capacity is a
// cheap length check and "did this mentee already request me?" is a membership
// test. One profile per (user, event) — upserted by the owner.
import mongoose from 'mongoose';

const MentorProfileSchema = new mongoose.Schema(
  {
    // The attendee who owns this profile.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this profile applies to — mentorship is event-scoped.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Whether they're offering mentorship, seeking it, or both.
    role: { type: String, enum: ['mentor', 'mentee', 'both'], default: 'mentee' },
    // The topics they mentor on / want guidance in, shown as Pills.
    topics: [{ type: String, trim: true, maxlength: 60 }],
    // A short self-description.
    bio: { type: String, default: '', trim: true, maxlength: 600 },
    // For mentors: how many mentees they can take on. Ignored for pure mentees.
    capacity: { type: Number, default: 3, min: 0, max: 50 },
    // The mentees who have been matched to this mentor (the filled-spots set).
    menteeOf: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// One profile per attendee per event.
MentorProfileSchema.index({ user: 1, event: 1 }, { unique: true });
// The primary read path: available mentors for an event.
MentorProfileSchema.index({ event: 1, role: 1 });

export default mongoose.model('MentorProfile', MentorProfileSchema);
