// ===== CONVENE BACKEND: models/SessionReminder.js =====
// A personal, custom reminder an attendee sets for a single session, distinct
// from the org-run notification center. Each reminder is owner-scoped (it belongs
// to one user + event) and points at a specific Session, with a `leadMinutes`
// lead time so the client (or a future scheduler) can fire it that many minutes
// before the session starts. An optional free-form `note` lets the attendee jot
// down why they want the nudge. A user may have at most one reminder per session
// — setting one again upserts the lead time / note rather than duplicating it.
import mongoose from 'mongoose';

const SessionReminderSchema = new mongoose.Schema(
  {
    // The attendee who owns this reminder — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this reminder belongs to (reminders are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session being reminded about.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    // How many minutes before the session starts the reminder should fire.
    leadMinutes: { type: Number, default: 15, min: 0 },
    // An optional note the attendee attaches to the reminder.
    note: { type: String, default: '', trim: true, maxlength: 280 }
  },
  { timestamps: true }
);

// One reminder per user + session: the write path upserts on this pair so a user
// can re-set a session's lead time / note without creating duplicates.
SessionReminderSchema.index({ user: 1, session: 1 }, { unique: true });
// The primary read path: a user's reminders within an event.
SessionReminderSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('SessionReminder', SessionReminderSchema);
