// ===== CONVENE BACKEND: models/LightningTalk.js =====
// A proposal to GIVE a 5-minute lightning talk at an event. Any attendee can
// propose a talk (title + abstract); other attendees upvote proposals they'd
// like to see, so `upvotes` is a toggleable set of users counted exactly once
// per person. Organizers slot the strongest proposals into the program by
// flipping `slotAssigned` and setting an `order` for the running sequence. The
// board is event-scoped and read by attendees of that event.
import mongoose from 'mongoose';

const LightningTalkSchema = new mongoose.Schema(
  {
    // The event this proposal belongs to (the board is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who proposed to give the talk.
    proposer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The talk's title.
    title: { type: String, required: true, trim: true, maxlength: 140 },
    // A short pitch for what the 5 minutes will cover.
    abstract: { type: String, required: true, trim: true, maxlength: 600 },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // Whether an organizer has slotted this talk into the program.
    slotAssigned: { type: Boolean, default: false },
    // The running order once slotted (0 until assigned a sequence).
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's proposals, newest first (most-upvoted then
// order ordering is applied in the route after projection).
LightningTalkSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('LightningTalk', LightningTalkSchema);
