// ===== CONVENE BACKEND: models/SpeedNetSignup.js =====
// A record that a user has signed up for a particular speed-networking session.
// The authoritative roster lives in SpeedNetSession.participants (so capacity can
// be enforced atomically), but a Signup row gives a per-user, queryable trail of
// which sessions a person joined — handy for "my sessions" views and for
// reconciling membership. A user has at most one signup per session.
import mongoose from 'mongoose';

const SpeedNetSignupSchema = new mongoose.Schema(
  {
    // Who signed up.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this signup belongs to (denormalized for event-scoped queries).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session they signed up for.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'SpeedNetSession', required: true, index: true }
  },
  { timestamps: true }
);

// A user signs up for a given session at most once.
SpeedNetSignupSchema.index({ user: 1, session: 1 }, { unique: true });

export default mongoose.model('SpeedNetSignup', SpeedNetSignupSchema);
