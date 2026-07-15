// ===== CONVENE BACKEND: models/GroupMessage.js =====
// A single message posted into a GroupSpace. The conversation is read oldest-first
// for one group, so the (group + createdAt) index answers that path directly.
// The author reference lets us shape each message with a display name.
import mongoose from 'mongoose';

const GroupMessageSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'GroupSpace', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 }
  },
  { timestamps: true }
);

// Read path: one group's messages in conversation order.
GroupMessageSchema.index({ group: 1, createdAt: 1 });

export default mongoose.model('GroupMessage', GroupMessageSchema);
