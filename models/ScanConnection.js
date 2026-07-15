// ===== CONVENE BACKEND: models/ScanConnection.js =====
// Scan-to-connect — a record of one attendee instantly exchanging contacts with
// another by entering/scanning their connect code (distinct from the Business
// Card share log, which records outbound card sends). Each successful scan records
// a connection from `fromUser` to `toUser` within an `event`; the route records
// the mirror direction too, so both parties see the other in their scan list.
// (fromUser, toUser, event) is unique so re-scanning the same code is idempotent
// and never duplicates the connection.
import mongoose from 'mongoose';

const ScanConnectionSchema = new mongoose.Schema(
  {
    // The event this scan connection happened in (the flow is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who performed the scan (entered the other person's code).
    fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The attendee whose connect code was scanned.
    toUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // When the connection was made.
    ts: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One connection per (event, fromUser, toUser) — re-scanning the same code upserts
// in place rather than piling up duplicate rows.
ScanConnectionSchema.index({ event: 1, fromUser: 1, toUser: 1 }, { unique: true });

export default mongoose.model('ScanConnection', ScanConnectionSchema);
