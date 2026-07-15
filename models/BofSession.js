// ===== CONVENE BACKEND: models/BofSession.js =====
// A Birds-of-a-Feather session — an attendee-proposed, ad-hoc "unconference"
// gathering inside an event. Anyone can propose one with a title, a short pitch,
// an optional room and time; others then upvote it to signal interest and join
// to commit to showing up. Both `upvotes` and `attendees` are toggleable sets of
// users, so each person counts exactly once and "did I vote / did I join?" is a
// cheap membership test. The proposer is recorded so the card can attribute it.
import mongoose from 'mongoose';

const BofSessionSchema = new mongoose.Schema(
  {
    // The event this session belongs to (BofF sessions are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who proposed it.
    proposer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Short headline for the gathering (e.g. "Rust for Embedded Systems").
    title: { type: String, required: true, trim: true, maxlength: 140 },
    // Longer pitch describing what the session is about.
    description: { type: String, default: '', trim: true, maxlength: 800 },
    // Optional room / location where it'll happen.
    room: { type: String, default: '', trim: true, maxlength: 120 },
    // Optional proposed time; may be omitted while the slot is still being figured out.
    time: { type: Date },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // The set of users who committed to attending, toggled on join.
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's sessions, newest first.
BofSessionSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('BofSession', BofSessionSchema);
