// ===== CONVENE BACKEND: models/Announcement.js =====
// Organizer broadcasts for an event. Pinned items float to the top of the feed
// (logistics, schedule changes, "lunch is served") while everything else reads
// newest-first.
import mongoose from 'mongoose';

const AnnouncementSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    pinned: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model('Announcement', AnnouncementSchema);
