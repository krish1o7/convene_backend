// ===== CONVENE BACKEND: models/Citation.js =====
// A saved citation in an attendee's personal library — the bibliographic record
// for a paper or session they want to cite later. Each citation belongs to one
// user inside one event, optionally pinned to a specific session. We keep a
// stable, human-ish `key` (a slug) so exported BibTeX/RIS entries get a sensible
// citation handle. Authors are stored as a single free-text string ("A. Smith,
// B. Jones") since attendees paste them straight from a program.
import mongoose from 'mongoose';

const CitationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Optional — the session/paper this citation was captured from.
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'AgendaItem' },
    // The work's title (required — it's the spine of any citation).
    title: { type: String, required: true, trim: true, maxlength: 400 },
    // Free-text author list, exactly as the attendee entered it.
    authors: { type: String, default: '', trim: true, maxlength: 600 },
    // Publication year, kept as a string so partial/unknown years survive.
    year: { type: String, default: '', trim: true, maxlength: 12 },
    // Venue / conference / journal name.
    venue: { type: String, default: '', trim: true, maxlength: 300 },
    // A slug used as the citation handle in exports (e.g. "smith2026systems").
    key: { type: String, default: '', trim: true, maxlength: 120 }
  },
  { timestamps: true }
);

// The primary read path: a user's whole library, newest first.
CitationSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('Citation', CitationSchema);
