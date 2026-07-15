// ===== CONVENE BACKEND: models/CommunityPost.js =====
// The event-wide community feed. One model serves both top-level posts and
// their replies: a reply is simply a post whose `parent` points at another
// post. Keeping replies in the same collection means the like mechanic and the
// author shaping are identical everywhere, and a single index (event + parent)
// answers both "the feed" (parent: null) and "this post's replies" cheaply.
import mongoose from 'mongoose';

const CommunityPostSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    // Users who liked this post. Stored as a set we toggle, so each person
    // counts exactly once regardless of how many times they tap.
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // When present, this post is a reply to the referenced post. Null/absent
    // marks a top-level post that appears in the main feed.
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', default: null, index: true }
  },
  { timestamps: true }
);

// The two read paths: feed for an event (parent: null) and replies for a post.
CommunityPostSchema.index({ event: 1, parent: 1, createdAt: -1 });

export default mongoose.model('CommunityPost', CommunityPostSchema);
