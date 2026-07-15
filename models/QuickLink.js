// ===== CONVENE BACKEND: models/QuickLink.js =====
// A curated shortcut on an event's Quick Links hub — a one-stop place for the
// important links and references attendees reach for again and again (the venue
// map, the schedule, the Wi-Fi details, the code of conduct, the help desk, the
// event's social channels, or any external resource). Each link has a `kind` that
// drives its iconography, an optional `url` (external/in-app kinds may omit it and
// simply display their subtitle), and an `order` that fixes its position so the
// hub reads in a deliberate, organizer-chosen sequence rather than insertion order.
import mongoose from 'mongoose';

const QuickLinkSchema = new mongoose.Schema(
  {
    // The event this link belongs to (the hub is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Short, tappable label, e.g. "Venue Map" or "Conference Wi-Fi".
    title: { type: String, required: true, trim: true, maxlength: 120 },
    // Supporting line shown under the title, e.g. "Level 2 floor plan".
    subtitle: { type: String, default: '', trim: true, maxlength: 240 },
    // The flavour of shortcut — drives the icon and how the client treats a tap.
    kind: {
      type: String,
      enum: ['map', 'schedule', 'wifi', 'conduct', 'help', 'social', 'external'],
      default: 'external'
    },
    // Where the link points. Optional: in-app kinds may carry no URL and just display.
    url: { type: String, default: '', trim: true, maxlength: 600 },
    // Fixed display position; lower numbers come first on the hub.
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's links in their organizer-chosen order.
QuickLinkSchema.index({ event: 1, order: 1 });

export default mongoose.model('QuickLink', QuickLinkSchema);
