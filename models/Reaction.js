// ===== CONVENE BACKEND: models/Reaction.js =====
// A lightweight, repeatable live reaction a user fires at a session during the
// talk (clap, heart, fire, etc.). Unlike Feedback there is no uniqueness
// constraint — a user can react as many times as they like, and each tap is
// recorded as its own document so summary counts reflect raw enthusiasm.
import mongoose from 'mongoose';

const ReactionSchema = new mongoose.Schema(
  {
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // A short stable key (e.g. 'clap', 'heart') rather than a literal emoji, so
    // the client controls rendering. Capped in the route to a known allow-list.
    emoji: { type: String, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('Reaction', ReactionSchema);
