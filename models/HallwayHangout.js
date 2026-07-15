// ===== CONVENE BACKEND: models/HallwayHangout.js =====
// A "hallway track" hangout — an informal, unstructured meetup happening *now* at
// an event, started by an attendee. The best conversations at a conference often
// happen in the hallway between sessions; this lets someone broadcast one ("Coffee
// + RAG chat by the west windows") so others can find and join it. Each hangout is
// event-scoped and has a host. `joiners` is a toggleable set of users — each person
// counts exactly once and "did I join?" is a cheap membership test. `active` flips
// to false when the host ends it, which drops it out of the live list.
import mongoose from 'mongoose';

const HallwayHangoutSchema = new mongoose.Schema(
  {
    // The event this hangout belongs to (the hallway track is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who started it. They get the "end" control on their own hangout.
    host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // What the hangout is about (e.g. "Coffee + RAG chat").
    topic: { type: String, required: true, trim: true, maxlength: 140 },
    // Where to find it (e.g. "West windows, 2nd floor").
    location: { type: String, required: true, trim: true, maxlength: 140 },
    // Optional extra context / vibe.
    note: { type: String, default: '', trim: true, maxlength: 400 },
    // Whether the hangout is live. The host ends it to flip this off.
    active: { type: Boolean, default: true },
    // The set of users who joined, toggled on join and counted for the badge.
    joiners: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's active hangouts, newest first.
HallwayHangoutSchema.index({ event: 1, active: 1, createdAt: -1 });

export default mongoose.model('HallwayHangout', HallwayHangoutSchema);
