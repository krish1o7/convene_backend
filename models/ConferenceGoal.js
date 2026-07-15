// ===== CONVENE BACKEND: models/ConferenceGoal.js =====
// A personal goal an attendee sets for themselves during an event — their private
// checklist. Goals are owner-scoped (each belongs to a single user + event) and
// come in three flavours: counting sessions attended, people met, or a freeform
// custom target. Progress is tracked against a numeric target; `done` lets a goal
// be marked complete explicitly (and is derived/kept in sync as progress climbs).
import mongoose from 'mongoose';

const ConferenceGoalSchema = new mongoose.Schema(
  {
    // The attendee who owns this goal — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this goal belongs to (goals are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Human-readable label, e.g. "Attend 5 sessions".
    text: { type: String, required: true, trim: true, maxlength: 200 },
    // The kind of goal — drives the suggested templates and iconography.
    kind: { type: String, enum: ['sessions', 'people', 'custom'], default: 'custom' },
    // The numeric target to reach (a target of 1 reads as a simple checkbox goal).
    target: { type: Number, default: 1, min: 1 },
    // How far along the attendee is toward the target.
    progress: { type: Number, default: 0, min: 0 },
    // Explicitly completed. Kept in sync as progress meets the target.
    done: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: a user's goals within an event, newest first.
ConferenceGoalSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('ConferenceGoal', ConferenceGoalSchema);
