// ===== CONVENE BACKEND: models/FocusPrefs.js =====
// A single attendee's personal Focus Mode preferences for an event — purely their
// own, owner-scoped settings. Records a do-not-disturb (quiet hours) window as two
// 'HH:MM' strings, whether alerts should be muted during the attendee's own
// sessions, and a running tally of minutes they've focused today (logged from the
// in-app focus session timer). There is exactly one prefs document per (user,
// event); reads create defaults lazily if none exists yet.
import mongoose from 'mongoose';

const FocusPrefsSchema = new mongoose.Schema(
  {
    // The attendee who owns these prefs — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event these prefs apply to (prefs are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // Start of the daily quiet-hours window, stored as a 24h 'HH:MM' string.
    quietStart: { type: String, default: '22:00' },
    // End of the daily quiet-hours window, stored as a 24h 'HH:MM' string.
    quietEnd: { type: String, default: '07:00' },
    // When true, alerts are suppressed while the attendee is in one of their own
    // saved/agenda sessions.
    muteDuringSessions: { type: Boolean, default: false },
    // Running total of minutes focused today, accumulated via the focus timer.
    focusMinutesToday: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

// One prefs document per (user, event) — the primary (and only) read path.
FocusPrefsSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('FocusPrefs', FocusPrefsSchema);
