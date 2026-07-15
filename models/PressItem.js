// ===== CONVENE BACKEND: models/PressItem.js =====
// A single item in an event's press & media room. One model spans three kinds of
// content, discriminated by `kind`:
//   - 'release'  — a press release (title + body, with an optional source url).
//   - 'mediakit' — a downloadable media-kit asset (title + url to the file).
//   - 'contact'  — a press contact (title = name, body = role, contactEmail).
// The room is event-scoped: items are always read for a single event and grouped
// by kind in the route. Items are organizer-curated content (not member-generated),
// surfaced read-only to attendees of the event.
import mongoose from 'mongoose';

const PressItemSchema = new mongoose.Schema(
  {
    // The event this press item belongs to (the room is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which kind of press content this is — drives how the client renders it.
    kind: {
      type: String,
      enum: ['release', 'mediakit', 'contact'],
      required: true
    },
    // Headline / asset name / contact name, depending on kind.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // Release body, or a contact's role; unused for media-kit assets.
    body: { type: String, default: '', trim: true, maxlength: 4000 },
    // Source url for a release, or the downloadable file for a media-kit asset.
    url: { type: String, default: '', trim: true },
    // A press contact's email (only set for 'contact' items).
    contactEmail: { type: String, default: '', trim: true }
  },
  { timestamps: true }
);

// The primary read path: an event's press items, grouped by kind in the route and
// ordered newest-first within each group.
PressItemSchema.index({ event: 1, kind: 1, createdAt: -1 });

export default mongoose.model('PressItem', PressItemSchema);
