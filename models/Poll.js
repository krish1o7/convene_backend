// ===== CONVENE BACKEND: models/Poll.js =====
// A live poll attached to a session. Each option tracks the set of voters
// (not a raw count) so a user can vote exactly once and results recompute
// honestly from the underlying voter lists.
import mongoose from 'mongoose';

const PollOptionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { _id: false }
);

const PollSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    question: { type: String, required: true },
    options: { type: [PollOptionSchema], default: [] },
    closed: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model('Poll', PollSchema);
