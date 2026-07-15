// ===== CONVENE BACKEND: models/JobApplication.js =====
// A single entry in an attendee's personal application tracker — the private
// companion to the event's public opportunity board. Each application is
// owner-scoped (one user + event) and records a company, a role, and the stage
// it has reached in the user's pipeline (interested → applied → interviewing →
// offer/rejected). An optional free-form note and an external link round it out.
// Reads and writes are restricted to the owner; nothing here is ever shared.
import mongoose from 'mongoose';

const JobApplicationSchema = new mongoose.Schema(
  {
    // The attendee who owns this application — reads and writes are restricted
    // to them (owner-private data, never surfaced to other attendees).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this application is tracked under (the tracker is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The company / organization being applied to.
    company: { type: String, required: true, trim: true, maxlength: 160 },
    // The role / position title.
    role: { type: String, required: true, trim: true, maxlength: 200 },
    // Where this application sits in the user's personal pipeline.
    stage: {
      type: String,
      enum: ['interested', 'applied', 'interviewing', 'offer', 'rejected'],
      default: 'interested'
    },
    // Free-form private note (next steps, recruiter name, etc.).
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    // Optional external link (job posting, application portal).
    link: { type: String, default: '', trim: true, maxlength: 500 }
  },
  { timestamps: true }
);

// The primary read path: a user's applications within an event, newest first.
JobApplicationSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('JobApplication', JobApplicationSchema);
