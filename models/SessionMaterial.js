// ===== CONVENE BACKEND: models/SessionMaterial.js =====
// A downloadable material attached to a session — slides, a handout, a code
// repository, an external link, or a recording. Materials are event-scoped and
// pinned to a specific session so the program can carry its supporting resources
// inline. Only organizers attach them (gated in the route via EventMembership),
// but every attendee can browse and open them. `addedBy` records the organizer
// who attached the material for attribution and abuse handling.
import mongoose from 'mongoose';

const SessionMaterialSchema = new mongoose.Schema(
  {
    // The event this material belongs to (materials are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The session this material supports. Required — a material always hangs off a
    // specific program item.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    // What kind of resource this is — drives the icon and the open/download label.
    kind: {
      type: String,
      enum: ['slides', 'handout', 'code', 'link', 'video'],
      default: 'link'
    },
    // A short human title for the resource.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // Where the resource lives (an absolute URL the client opens).
    url: { type: String, required: true, trim: true, maxlength: 2000 },
    // The organizer who attached this material (for attribution / abuse handling).
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true }
);

// The primary read path: an event's materials, grouped by session and newest
// first within a session (ordering is finalized in the route after projection).
SessionMaterialSchema.index({ event: 1, session: 1, createdAt: -1 });

export default mongoose.model('SessionMaterial', SessionMaterialSchema);
