// ===== CONVENE BACKEND: models/SessionQuote.js =====
// Quote Wall — a memorable quote or soundbite captured from a talk at an event.
// Any attendee can post a quote, attributing it to the speaker and the session
// it came from. Other attendees upvote to surface the best ones; `upvotes` is a
// toggleable set of users, so each person counts exactly once and "did I vote?"
// is a cheap membership test. The wall is event-scoped, and the original poster
// is recorded so the server can resolve `isMine` and gate deletion to the author.
import mongoose from 'mongoose';

const SessionQuoteSchema = new mongoose.Schema(
  {
    // The event this quote belongs to (the wall is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who captured and posted the quote.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The talk the quote came from.
    sessionTitle: { type: String, required: true, trim: true, maxlength: 200 },
    // Who said it.
    speakerName: { type: String, required: true, trim: true, maxlength: 120 },
    // The memorable line itself.
    quote: { type: String, required: true, trim: true, maxlength: 600 },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's quotes, newest first (most-upvoted ordering
// is applied in the route after projection).
SessionQuoteSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('SessionQuote', SessionQuoteSchema);
