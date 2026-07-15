// ===== CONVENE BACKEND: models/Note.js =====
// A user's private note tied to a session. One note per (user, session).
import mongoose from 'mongoose';

const NoteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
    body: { type: String, default: '' }
  },
  { timestamps: true }
);

NoteSchema.index({ user: 1, session: 1 }, { unique: true });

export default mongoose.model('Note', NoteSchema);
