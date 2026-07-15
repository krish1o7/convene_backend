// ===== CONVENE BACKEND: models/Channel.js =====
// A year-round, persistent topic channel — broader than the event-scoped group
// spaces. Channels are not tied to a single event: they live across the whole
// community (e.g. "Systems", "HCI", "Careers"). Members "follow" a channel to
// subscribe to its feed; following is a toggleable set so each person counts
// exactly once and "am I following?" is a cheap membership test. The actual
// conversation lives in ChannelPost, keyed back to the channel.
import mongoose from 'mongoose';

const ChannelSchema = new mongoose.Schema(
  {
    // Display name for the channel (e.g. "Systems & Networking").
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // URL-friendly identifier, unique across all channels.
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 80 },
    // Longer description of what the channel is for.
    description: { type: String, default: '', trim: true, maxlength: 500 },
    // One-line topic tag shown alongside the name.
    topic: { type: String, default: '', trim: true, maxlength: 120 },
    // The set of users following this channel. Toggled on follow; counted for the badge.
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: all channels, newest first.
ChannelSchema.index({ createdAt: -1 });

export default mongoose.model('Channel', ChannelSchema);
