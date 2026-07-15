// ===== CONVENE BACKEND: models/NotificationPreference.js =====
// Per user, per event, per category. This is how a user mutes a category or
// sets quiet hours. Quiet hours are stored as "HH:MM" strings in the user's day.
import mongoose from 'mongoose';

const NotificationPreferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    category: {
      type: String,
      enum: ['agenda', 'networking', 'sponsor', 'logistics', 'system'],
      required: true
    },
    muted: { type: Boolean, default: false },
    quietHoursStart: { type: String, default: '' }, // "22:00"
    quietHoursEnd: { type: String, default: '' }     // "07:00"
  },
  { timestamps: true }
);

// One preference row per (user, event, category).
NotificationPreferenceSchema.index({ user: 1, event: 1, category: 1 }, { unique: true });

export default mongoose.model('NotificationPreference', NotificationPreferenceSchema);
