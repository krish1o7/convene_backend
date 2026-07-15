// ===== CONVENE BACKEND: models/Meeting.js =====
// A scheduled 1:1. Status includes no_show so we can measure follow-through,
// not just acceptance.
import mongoose from 'mongoose';

const MeetingSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    invitee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    slotTime: Date,
    locationText: { type: String, default: '' },
    status: {
      type: String,
      enum: ['requested', 'accepted', 'declined', 'completed', 'no_show'],
      default: 'requested'
    },
    respondedAt: Date
  },
  { timestamps: true }
);

export default mongoose.model('Meeting', MeetingSchema);
