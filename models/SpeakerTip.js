// ===== CONVENE BACKEND: models/SpeakerTip.js =====
// A symbolic "tip jar" token of thanks sent from one attendee to a speaker.
// These are purely appreciative — no money changes hands and no real payment is
// involved; `amountTokens` is just a small gesture sized 1/3/5 ("coffee" units).
// Tips are recorded per event so the route can show the FROM-user their own sent
// tips and the running total of tokens given across the event. The speaker is
// stored by display name (sessions carry speakers as plain names), so no speaker
// account is required to receive thanks.
import mongoose from 'mongoose';

const SpeakerTipSchema = new mongoose.Schema(
  {
    // The event this tip belongs to (the jar is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who sent the tip. Only they can read their own sent tips.
    fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The speaker being thanked, by display name (as it appears on sessions).
    speakerName: { type: String, required: true, trim: true, maxlength: 200 },
    // The symbolic token amount — a small fixed gesture, not a payment.
    amountTokens: { type: Number, enum: [1, 3, 5], default: 1 },
    // An optional short note of thanks shown alongside the tip.
    message: { type: String, default: '', trim: true, maxlength: 280 }
  },
  { timestamps: true }
);

// The primary read path: a user's own sent tips for an event, newest first.
SpeakerTipSchema.index({ event: 1, fromUser: 1, createdAt: -1 });

export default mongoose.model('SpeakerTip', SpeakerTipSchema);
