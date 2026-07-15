// ===== CONVENE BACKEND: models/CardShare.js =====
// A log entry recording that one attendee shared their business card with
// another, scoped to an event. The pair (fromCard → toUser) plus a timestamp is
// enough to power both directions of the "Shared with" / "Received from" lists:
// the owner of fromCard sees who they handed their card to, and the recipient
// (toUser) sees whose cards they collected. Shares are append-only history.
import mongoose from 'mongoose';

const CardShareSchema = new mongoose.Schema(
  {
    // The card that was shared (its owner is the sender).
    fromCard: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessCard', required: true },
    // The attendee who received the card.
    toUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event the exchange happened at (scopes the history).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // When the share happened.
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// Primary read paths: shares for an event, newest first.
CardShareSchema.index({ event: 1, ts: -1 });
CardShareSchema.index({ toUser: 1, ts: -1 });

export default mongoose.model('CardShare', CardShareSchema);
