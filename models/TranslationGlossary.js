// ===== CONVENE BACKEND: models/TranslationGlossary.js =====
// A per-language glossary entry for the Live Translation feature. Real machine
// translation is out of scope for the demo, so the app ships a small, static
// dictionary of common UI phrases per language. This model lets that glossary be
// persisted/extended in the database when present; the route falls back to a
// built-in static dictionary so the feature always works even with an empty
// collection. Entries are keyed by (language, phrase) and are global (not
// event-scoped), since the UI vocabulary is the same across every event.
import mongoose from 'mongoose';

const TranslationGlossarySchema = new mongoose.Schema(
  {
    // The target language code this entry translates into.
    language: {
      type: String,
      required: true,
      enum: ['es', 'fr', 'de', 'zh', 'hi'],
      index: true
    },
    // The canonical English UI phrase being translated (the lookup key).
    phrase: { type: String, required: true, trim: true },
    // The illustrative translation shown in the demo.
    translation: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

// Each phrase has at most one entry per language.
TranslationGlossarySchema.index({ language: 1, phrase: 1 }, { unique: true });

export default mongoose.model('TranslationGlossary', TranslationGlossarySchema);
