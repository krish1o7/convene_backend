// ===== CONVENE BACKEND: models/RecapDigest.js =====
// A user's saved highlight for one day of an event — the single moment they want
// remembered in their end-of-day Recap Digest. The digest itself is composed on
// the fly from existing collections (session check-ins, new connections, notes,
// announcements), so this model stores only the one piece of state that can't be
// derived: a free-form, self-authored highlight for a given calendar day. One
// highlight per (user, event, day); re-saving upserts in place so a day always
// has at most one highlight. `day` is the YYYY-MM-DD string in the server's
// timezone, which keeps "today" lookups a cheap exact-match.
import mongoose from 'mongoose';

const RecapDigestHighlightSchema = new mongoose.Schema(
  {
    // The attendee this highlight belongs to (owner-private).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the day belongs to.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The calendar day this highlight is for, as a YYYY-MM-DD string.
    day: { type: String, required: true },
    // The self-authored highlight of the day.
    text: { type: String, default: '', trim: true, maxlength: 400 }
  },
  { timestamps: true }
);

// One highlight per (user, event, day): saving again updates in place.
RecapDigestHighlightSchema.index({ user: 1, event: 1, day: 1 }, { unique: true });

export default mongoose.model('RecapDigestHighlight', RecapDigestHighlightSchema);
