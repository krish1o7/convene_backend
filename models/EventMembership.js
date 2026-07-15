// ===== CONVENE BACKEND: models/EventMembership.js =====
// Links a user to an event they have joined ("My Events"), with a role. A user
// can belong to many events and freely switch the app's active event between
// them. Membership is unique per (user, event); re-joining upserts in place.
import mongoose from 'mongoose';

const EventMembershipSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    role: {
      type: String,
      enum: ['attendee', 'organizer', 'speaker', 'sponsor'],
      default: 'attendee'
    }
  },
  { timestamps: true }
);

// One membership per (user, event) — re-joining updates in place.
EventMembershipSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('EventMembership', EventMembershipSchema);
