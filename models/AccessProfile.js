// ===== CONVENE BACKEND: models/AccessProfile.js =====
// A persistent personal accessibility profile an attendee keeps for an event —
// distinct from a per-session access request. It records which broad access
// categories apply to the person (mobility, vision, hearing, cognitive), a
// preferred seating choice, free-form notes, and whether the attendee is willing
// to share the profile with organizers so they can accommodate proactively. The
// profile is owner-private: exactly one document exists per (user, event) pair,
// so a unique compound index enforces the one-profile-per-event invariant and a
// missing profile is lazily created with sensible defaults by the route.
import mongoose from 'mongoose';

const AccessProfileSchema = new mongoose.Schema(
  {
    // The attendee this profile belongs to (owner-private; never shared verbatim).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event this profile applies to (the profile is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Broad access categories the attendee wants accommodated.
    mobility: { type: Boolean, default: false },
    vision: { type: Boolean, default: false },
    hearing: { type: Boolean, default: false },
    cognitive: { type: Boolean, default: false },
    // A preferred seating arrangement, chosen from a small fixed set.
    preferredSeating: {
      type: String,
      enum: ['none', 'front', 'aisle', 'near-exit', 'wheelchair', 'quiet'],
      default: 'none'
    },
    // Free-form notes the attendee can add for organizers (e.g. specifics).
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    // Whether the attendee consents to organizers seeing this profile.
    sharePublicly: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// One profile per attendee per event: the (user, event) pair is unique so the
// lazy "find or create default" read path never produces duplicates.
AccessProfileSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('AccessProfile', AccessProfileSchema);
