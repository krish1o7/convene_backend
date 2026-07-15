// ===== CONVENE BACKEND: models/GlossaryTerm.js =====
// A single entry in an event's field glossary — a term or acronym used at the
// conference, with a plain-language definition and a loose category for grouping.
// Glossaries are organizer-curated reference content (not member-generated), so
// reading them only requires being a member of the event. The list is browsed
// and searched alphabetically; the route filters case-insensitively across the
// term, its acronym, and the definition.
import mongoose from 'mongoose';

const GlossaryTermSchema = new mongoose.Schema(
  {
    // The event this term belongs to (the glossary is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The term itself, e.g. "Federated Learning".
    term: { type: String, required: true, trim: true, maxlength: 160 },
    // An optional short form / acronym, e.g. "FL". Surfaced as a Pill in the UI.
    acronym: { type: String, default: '', trim: true, maxlength: 40 },
    // The plain-language explanation of the term.
    definition: { type: String, required: true, trim: true, maxlength: 1200 },
    // A loose grouping for the entry, e.g. "Machine Learning" or "Networking".
    category: { type: String, default: '', trim: true, maxlength: 80 }
  },
  { timestamps: true }
);

// The primary read path: an event's terms in alphabetical order.
GlossaryTermSchema.index({ event: 1, term: 1 });

export default mongoose.model('GlossaryTerm', GlossaryTermSchema);
