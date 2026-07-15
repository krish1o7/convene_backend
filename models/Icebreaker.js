// ===== CONVENE BACKEND: models/Icebreaker.js =====
// A conversation-starter prompt for an event — a small, curated card you can pull
// up to break the ice with someone new ("What problem are you most excited to
// solve this year?"). Each prompt is event-scoped and tagged with a category so
// attendees can steer toward research, career, fun, or deeper questions.
// `favoritedBy` is a toggleable set of users, so each person counts exactly once
// for the favorite badge and "did I favorite this?" is a cheap membership test.
import mongoose from 'mongoose';

const IcebreakerSchema = new mongoose.Schema(
  {
    // The event this prompt belongs to (the deck is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The conversation-starter text itself.
    text: { type: String, required: true, trim: true, maxlength: 400 },
    // Which flavor of conversation the prompt nudges toward.
    category: {
      type: String,
      enum: ['research', 'career', 'fun', 'deep'],
      default: 'fun'
    },
    // The set of users who favorited this prompt, toggled on favorite and counted
    // for the badge.
    favoritedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's prompts, newest first.
IcebreakerSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('Icebreaker', IcebreakerSchema);
