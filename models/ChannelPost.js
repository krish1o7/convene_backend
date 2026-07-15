// ===== CONVENE BACKEND: models/ChannelPost.js =====
// A single post in a community Channel's feed, keyed back to the channel and its
// author. Posts are read oldest-first as a running conversation; the `ts`
// timestamp orders them. We keep the schema lightweight — the channel itself
// owns the follower set and metadata.
import mongoose from 'mongoose';

const ChannelPostSchema = new mongoose.Schema(
  {
    channel: { type: mongoose.Schema.Types.ObjectId, ref: 'Channel', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The post text.
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    // Explicit post time so the feed orders cleanly even if writes race.
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// The primary read path: a channel's posts, oldest first.
ChannelPostSchema.index({ channel: 1, ts: 1 });

export default mongoose.model('ChannelPost', ChannelPostSchema);
