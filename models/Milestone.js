// ===== CONVENE BACKEND: models/Milestone.js =====
// A key moment on an event's countdown timeline — the conference opening, a
// flagship keynote, a social/mixer, the closing, or a submission deadline. Each
// milestone is event-scoped and timestamped; the countdown route sorts them by
// time and annotates each with a computed past/now/upcoming status relative to
// server time, so the iOS timeline never has to trust the client clock.
import mongoose from 'mongoose';

const MilestoneSchema = new mongoose.Schema(
  {
    // The event this milestone belongs to (the timeline is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // What the moment is called on the timeline.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // When the moment happens. Status (past/now/upcoming) is derived from this
    // against server time in the route.
    time: { type: Date, required: true },
    // Which kind of moment this is, used to pick an icon on the timeline.
    kind: {
      type: String,
      enum: ['opening', 'keynote', 'social', 'closing', 'deadline'],
      default: 'keynote'
    }
  },
  { timestamps: true }
);

// The primary read path: an event's milestones in chronological order.
MilestoneSchema.index({ event: 1, time: 1 });

export default mongoose.model('Milestone', MilestoneSchema);
