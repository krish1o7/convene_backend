// ===== CONVENE BACKEND: models/OfficeHourSlot.js =====
// A speaker-published office-hour slot: a fixed window a host opens for a 1:1
// conversation with any attendee. `bookedBy` is empty while the slot is open and
// set to the booking attendee once claimed, which both reserves it and lets us
// answer "is this mine?" per viewer. `hostName` is denormalised at publish time
// so the list can attribute a slot without populating the host on every read.
import mongoose from 'mongoose';

const OfficeHourSlotSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hostName: { type: String, default: '' },
    topic: { type: String, default: '' },
    startTime: { type: Date, required: true },
    durationMin: { type: Number, default: 15 },
    bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true }
  },
  { timestamps: true }
);

export default mongoose.model('OfficeHourSlot', OfficeHourSlotSchema);
