// ===== CONVENE BACKEND: models/LivePoll.js =====
// An organizer-pushed live audience poll — distinct from the structured Q&A. An
// organizer publishes a question with a fixed set of options and opens it to the
// room; attendees cast a single vote that they can change while the poll is open.
// Votes are stored as one record per voter ({ user, optionIndex }) so a person
// counts exactly once and replacing a vote is a simple per-user update. When the
// organizer closes the poll, voting stops but the bar results remain visible.
import mongoose from 'mongoose';

// A single attendee's vote. One entry per voter; the optionIndex points into the
// poll's `options` array. Replacing a vote rewrites this entry in place.
const LivePollVoteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    optionIndex: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const LivePollSchema = new mongoose.Schema(
  {
    // The event this poll belongs to (polls are event-scoped and pushed live).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The organizer who published the poll. Recorded for attribution/abuse.
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The question put to the room.
    question: { type: String, required: true, trim: true, maxlength: 280 },
    // The fixed set of answer options the audience picks from.
    options: {
      type: [{ type: String, trim: true, maxlength: 140 }],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 8,
        message: 'A poll needs between 2 and 8 options'
      }
    },
    // Whether voting is currently open. Organizers toggle this; closed polls keep
    // their bar results visible but reject new votes.
    open: { type: Boolean, default: true },
    // One record per voter; replacing a vote rewrites the voter's entry in place.
    votes: { type: [LivePollVoteSchema], default: [] }
  },
  { timestamps: true }
);

// The primary read path: an event's polls, newest first.
LivePollSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('LivePoll', LivePollSchema);
