// ===== CONVENE BACKEND: models/HuntTask.js =====
// One task in an event's scavenger hunt. Attendees find a `code` somewhere in
// the physical/virtual venue (a poster, a booth, a slide) and redeem it for
// points. The code is the secret; title and hint are the public breadcrumbs.
import mongoose from 'mongoose';

const HuntTaskSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    title: { type: String, required: true },
    // The redemption code. Matched case-insensitively at /complete time, so we
    // store it normalized (upper-cased, trimmed) to keep comparisons simple.
    code: { type: String, required: true },
    points: { type: Number, required: true, default: 10 },
    hint: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('HuntTask', HuntTaskSchema);
