// ===== CONVENE BACKEND: models/ConferenceWrapped.js =====
// Conference Wrapped is a *computed* view — the attendee's personal "year in
// review" for an event, derived live from collections they already populate
// (saved sessions, check-ins, connections, notes, badges, tips, and more). There
// is no Wrapped document to persist: re-computing on every read keeps the card
// honest as the attendee keeps using the app. This file exists only so the route
// can `import` a stable model handle alongside its peers; it is a thin marker
// collection (never written by the Wrapped route) that records, at most, the last
// time a user opened their Wrapped, so analytics can see engagement without the
// computed numbers ever being cached or going stale.
import mongoose from 'mongoose';

const ConferenceWrappedSchema = new mongoose.Schema(
  {
    // The attendee whose Wrapped this view belongs to.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the Wrapped summarizes (Wrapped is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // When the attendee last opened their Wrapped — engagement only, never the
    // numbers themselves (those are always recomputed).
    lastViewedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

// One marker row per (user, event): opening Wrapped again updates in place.
ConferenceWrappedSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('ConferenceWrapped', ConferenceWrappedSchema);
