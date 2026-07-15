// ===== CONVENE BACKEND: models/Message.js =====
// Direct messages between two attendees, optionally scoped to an event.
// A conversation is implicit: it's the set of messages between any two users.
// readAt lets the recipient's client distinguish unread from read.
import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
    body: { type: String, required: true },
    sentAt: { type: Date, default: Date.now },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// Fast lookup of a conversation between two people and of a user's inbox.
MessageSchema.index({ sender: 1, recipient: 1, sentAt: 1 });
MessageSchema.index({ recipient: 1, readAt: 1 });

export default mongoose.model('Message', MessageSchema);
