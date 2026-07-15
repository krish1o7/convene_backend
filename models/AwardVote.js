// ===== CONVENE BACKEND: models/AwardVote.js =====
// A single attendee's vote in a people's-choice award. Each user gets exactly one
// vote per award (enforced by a unique compound index on award+user), and the
// vote simply records which nominee they picked by its stable `nomineeKey`.
// Switching your pick while the award is open is an update to this same document,
// not a new vote, so tallies stay one-person-one-vote.
import mongoose from 'mongoose';

const AwardVoteSchema = new mongoose.Schema(
  {
    // The award being voted in.
    award: { type: mongoose.Schema.Types.ObjectId, ref: 'Award', required: true },
    // The attendee casting the vote.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The chosen nominee's stable key (matches a Nominee.key on the award).
    nomineeKey: { type: String, required: true, trim: true, maxlength: 80 }
  },
  { timestamps: true }
);

// One vote per user per award — switching is an update, never a second row.
AwardVoteSchema.index({ award: 1, user: 1 }, { unique: true });

export default mongoose.model('AwardVote', AwardVoteSchema);
