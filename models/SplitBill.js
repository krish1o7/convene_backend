// ===== CONVENE BACKEND: models/SplitBill.js =====
// A shared-cost split bill — for splitting dinners, taxis, and other group
// expenses with people you met at an event. Distinct from the personal Expense
// Tracker: a SplitBill is owned by the person who paid (the `payer`) and records
// the named participants who owe a share, each with a `settled` flag the payer
// flips as people pay them back. The per-person share is computed in the route
// (total / participant count) rather than stored, so it always stays consistent
// with the participant list. Owner-scoped: only the payer can read or mutate it.
import mongoose from 'mongoose';

// One named participant on a split bill and whether they've paid the payer back.
const SplitBillParticipantSchema = new mongoose.Schema(
  {
    // The participant's display name (someone you met — not necessarily a user).
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Whether this participant has settled their share with the payer.
    settled: { type: Boolean, default: false }
  },
  { _id: false }
);

const SplitBillSchema = new mongoose.Schema(
  {
    // The event this split bill belongs to (gating reads/writes to attendees).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The user who paid and owns this bill — only they can see or change it.
    payer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // What the shared cost was for (e.g. "Group dinner", "Airport taxi").
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // The total amount in integer cents, to avoid floating-point money drift.
    totalCents: { type: Number, required: true, min: 0 },
    // The people splitting the cost, each with their settled state.
    participants: { type: [SplitBillParticipantSchema], default: [] }
  },
  { timestamps: true }
);

// The primary read path: a payer's bills for an event, newest first.
SplitBillSchema.index({ payer: 1, event: 1, createdAt: -1 });

export default mongoose.model('SplitBill', SplitBillSchema);
