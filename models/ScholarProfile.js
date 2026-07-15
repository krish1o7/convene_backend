// ===== CONVENE BACKEND: models/ScholarProfile.js =====
// An attendee's academic identity. Convene uses this to ground networking and
// session recommendations in real scholarly footprint: an ORCID iD, a Google
// Scholar profile, headline bibliometrics (h-index, citation count) and a short
// list of representative papers. One row per user (account-wide). Real ORCID API
// enrichment is a future enhancement — for now /import is a mock that just
// records the iD so the data model and UI can be exercised end to end.
import mongoose from 'mongoose';

// A single representative publication. Kept intentionally light: enough to
// display in a list and to feed topical matching, not a full bibliographic
// record.
const PaperSchema = new mongoose.Schema(
  {
    title: { type: String, default: '' },
    year: { type: Number, default: null },
    venue: { type: String, default: '' }
  },
  { _id: false }
);

const ScholarProfileSchema = new mongoose.Schema(
  {
    // The owner. Unique so there is exactly one scholar profile per attendee.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },

    // ORCID iD, e.g. "0000-0002-1825-0097". Stored as-entered; validation is
    // deliberately lenient so partial/early input is never lost.
    orcid: { type: String, default: '' },

    // Public Google Scholar profile URL.
    scholarUrl: { type: String, default: '' },

    // Headline bibliometrics. Self-reported today; ORCID/Scholar-sourced later.
    hIndex: { type: Number, default: 0 },
    citations: { type: Number, default: 0 },

    // A short, curated list of representative works.
    papers: { type: [PaperSchema], default: [] }
  },
  { timestamps: true }
);

export default mongoose.model('ScholarProfile', ScholarProfileSchema);
