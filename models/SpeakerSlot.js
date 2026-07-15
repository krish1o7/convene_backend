// ===== CONVENE BACKEND: models/SpeakerSlot.js =====
// A speaking slot for the Green Room — the speaker-prep hub. Each slot records a
// session a named speaker is presenting during an event: where and when it runs,
// how long it lasts, and whether the speaker has uploaded their slides yet.
// Slots are matched to the signed-in user by `speakerName` so a presenter sees
// exactly their own slots; `slidesUploaded` is a per-slot checkbox the speaker
// toggles from their Green Room as they get ready.
import mongoose from 'mongoose';

const SpeakerSlotSchema = new mongoose.Schema(
  {
    // The event this speaking slot belongs to (slots are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The display name of the speaker presenting this slot. Matched against the
    // signed-in user's name so they only ever see (and toggle) their own slots.
    speakerName: { type: String, required: true, trim: true, maxlength: 160 },
    // The title of the session being presented.
    sessionTitle: { type: String, required: true, trim: true, maxlength: 200 },
    // Where it happens, e.g. "Hall A" or "Room 204".
    room: { type: String, default: '', trim: true, maxlength: 120 },
    // When the slot starts.
    startTime: { type: Date, required: true },
    // How long it runs, in minutes.
    durationMin: { type: Number, default: 30, min: 1 },
    // Whether the speaker has uploaded their slides yet. Toggled by the owner.
    slidesUploaded: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// The primary read path: an event's speaking slots in chronological order.
SpeakerSlotSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('SpeakerSlot', SpeakerSlotSchema);
