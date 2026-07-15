// ===== CONVENE BACKEND: models/InterestsCloudSnapshot.js =====
// An optional cached snapshot of an event's "interests cloud" — the aggregated
// tally of how many of the event's members share each interest. The live cloud
// is computed on demand from EventMembership -> User.interests (see
// routes/interestscloud.js), so this snapshot is NOT required for the feature to
// work; it exists so an organizer-side job could persist a point-in-time cloud
// (e.g. for a printed program or a kiosk) without re-running the aggregation.
// Each snapshot is event-scoped and stores the ranked [{ interest, count }] tally
// plus the number of members it was computed from.
import mongoose from 'mongoose';

// A single ranked interest within a snapshot: the normalized interest label and
// how many members listed it.
const InterestsCloudEntrySchema = new mongoose.Schema(
  {
    interest: { type: String, required: true, trim: true },
    count: { type: Number, required: true, min: 0, default: 0 }
  },
  { _id: false }
);

const InterestsCloudSnapshotSchema = new mongoose.Schema(
  {
    // The event this cloud belongs to (the cloud is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // How many members the snapshot was aggregated from.
    memberCount: { type: Number, required: true, min: 0, default: 0 },
    // The ranked tally, most-popular first.
    entries: { type: [InterestsCloudEntrySchema], default: [] }
  },
  { timestamps: true }
);

// The primary read path: an event's snapshots, newest first.
InterestsCloudSnapshotSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('InterestsCloudSnapshot', InterestsCloudSnapshotSchema);
