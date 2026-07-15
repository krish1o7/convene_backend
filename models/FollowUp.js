// ===== CONVENE BACKEND: models/FollowUp.js =====
// A follow-up reminder an attendee jots after meeting someone at an event — their
// private to-do for staying in touch. Follow-ups are owner-scoped (each belongs to
// a single user + event): only the user who created one can read, update, or
// delete it. A follow-up names the person met, carries a free-form note, an
// optional due date to nudge by, and a `done` flag once the attendee has actually
// reached out.
import mongoose from 'mongoose';

const FollowUpSchema = new mongoose.Schema(
  {
    // The attendee who owns this reminder — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this follow-up belongs to (follow-ups are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Who the attendee met and wants to follow up with.
    personName: { type: String, required: true, trim: true, maxlength: 120 },
    // Free-form note — context, what to send, what was discussed.
    note: { type: String, default: '', trim: true, maxlength: 600 },
    // Optional date to be reminded by; null means no particular deadline.
    dueDate: { type: Date, default: null },
    // Whether the attendee has followed up. Open items sort ahead of done ones.
    done: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: a user's follow-ups within an event, newest first
// (open-before-done ordering is applied in the route after projection).
FollowUpSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('FollowUp', FollowUpSchema);
