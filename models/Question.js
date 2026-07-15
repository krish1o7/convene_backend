// ===== CONVENE BACKEND: models/Question.js =====
// An audience question asked during a session's live Q&A. Upvotes drive the
// sort order so the room's most-wanted questions surface to the top, fixing
// the "best questions get buried" failure of unmoderated chat-style Q&A.
import mongoose from 'mongoose';

const QuestionSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    askedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true },
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: {
      type: String,
      enum: ['pending', 'answered', 'dismissed'],
      default: 'pending'
    }
  },
  { timestamps: true }
);

export default mongoose.model('Question', QuestionSchema);
