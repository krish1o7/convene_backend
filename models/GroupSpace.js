// ===== CONVENE BACKEND: models/GroupSpace.js =====
// A topic-based "group space" within an event — a lightweight room attendees can
// join to chat around a shared interest (a track, a hallway topic, a working
// group). Membership is a simple set of users we toggle on join, so each person
// counts exactly once and "did I join?" is a cheap membership test. The actual
// conversation lives in GroupMessage, keyed back to the group.
import mongoose from 'mongoose';

const GroupSpaceSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Display name for the room (e.g. "Systems & Networking").
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // One-line description of what the room is about.
    topic: { type: String, default: '', trim: true, maxlength: 280 },
    // The set of users who have joined. Toggled on join; counted for the badge.
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: all groups for an event, newest first.
GroupSpaceSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('GroupSpace', GroupSpaceSchema);
