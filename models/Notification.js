// ===== CONVENE BACKEND: models/Notification.js =====
// One message to one user. Every notification is traceable to its source
// (sourceType + sourceId), so the app can always answer "why did I get this?".
import mongoose from 'mongoose';

const NotificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    category: {
      type: String,
      enum: ['agenda', 'networking', 'sponsor', 'logistics', 'system'],
      default: 'system'
    },
    sourceType: { type: String, default: '' }, // e.g. 'session'
    sourceId: { type: String, default: '' },    // id of that thing
    isRead: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model('Notification', NotificationSchema);
