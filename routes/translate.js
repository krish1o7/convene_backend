// ===== CONVENE BACKEND: routes/translate.js =====
// Live Translation — render an event's session program in a chosen language.
// Real machine translation is out of scope for the demo, so this route builds a
// *structurally real* response from illustrative text: each session comes back
// with a "[lang] "-prefixed translated title plus the original title underneath,
// and a short translated blurb. UI phrases (the picker labels, the disclaimer)
// are served from a small static dictionary per language so the client can be
// fully localized without any external API. A built-in glossary is the source of
// truth; if the TranslationGlossary collection has overrides for a language they
// are layered on top, so the feature works with an empty collection.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import TranslationGlossary from '../models/TranslationGlossary.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The languages the demo can "translate" into, with display metadata for the
// client's language picker (flag emoji + endonym + English name).
const LANGUAGES = [
  { code: 'es', label: 'Español', english: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', label: 'Français', english: 'French', flag: '🇫🇷' },
  { code: 'de', label: 'Deutsch', english: 'German', flag: '🇩🇪' },
  { code: 'zh', label: '中文', english: 'Chinese', flag: '🇨🇳' },
  { code: 'hi', label: 'हिन्दी', english: 'Hindi', flag: '🇮🇳' }
];

const LANG_CODES = LANGUAGES.map((l) => l.code);

// A small static dictionary of UI phrases per language. These are the illustrative
// strings shown around the translated program (disclaimer, blurb template, and a
// few common labels). Kept intentionally short — the point is a real structure,
// not real localization.
const GLOSSARY = {
  es: {
    'Translated program': 'Programa traducido',
    'Original': 'Original',
    'Session blurb': 'Una sesión sobre {title} en este evento.',
    disclaimer: 'Las traducciones son ilustrativas para la demostración.'
  },
  fr: {
    'Translated program': 'Programme traduit',
    'Original': 'Original',
    'Session blurb': 'Une session sur {title} lors de cet événement.',
    disclaimer: 'Les traductions sont illustratives pour la démonstration.'
  },
  de: {
    'Translated program': 'Übersetztes Programm',
    'Original': 'Original',
    'Session blurb': 'Eine Sitzung über {title} bei dieser Veranstaltung.',
    disclaimer: 'Die Übersetzungen sind für die Demo nur illustrativ.'
  },
  zh: {
    'Translated program': '已翻译的议程',
    'Original': '原文',
    'Session blurb': '本次活动中关于 {title} 的一场会议。',
    disclaimer: '本演示中的翻译仅供示意。'
  },
  hi: {
    'Translated program': 'अनुवादित कार्यक्रम',
    'Original': 'मूल',
    'Session blurb': 'इस आयोजन में {title} पर एक सत्र।',
    disclaimer: 'इस डेमो में अनुवाद केवल उदाहरण के लिए हैं।'
  }
};

// Merge the built-in glossary for a language with any database overrides. DB
// overrides win, so the static dictionary is a safe default for an empty
// collection. Returns a plain phrase->translation map.
const glossaryFor = async (lang) => {
  const base = { ...(GLOSSARY[lang] || {}) };
  const overrides = await TranslationGlossary.find({ language: lang }).lean();
  for (const o of overrides) {
    base[o.phrase] = o.translation;
  }
  return base;
};

// Shape one session into its translated form. The translated title is the
// original prefixed with "[lang] " (illustrative, but a real per-language
// label); the original is returned alongside so the UI can show both.
const translatedSession = (s, lang, phrases) => {
  const blurbTemplate = phrases['Session blurb'] || 'A session about {title}.';
  return {
    id: String(s._id),
    title: `[${lang}] ${s.title}`,
    originalTitle: s.title,
    blurb: blurbTemplate.replace('{title}', s.title),
    track: s.track || '',
    room: s.room || '',
    startTime: s.startTime
  };
};

// GET /api/translate?event=<id>&lang=<code>
// Returns the event's program "translated" into the chosen language, plus the
// list of supported languages and the localized UI phrases for the client. The
// language defaults to the first supported one when missing/unknown.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of the event may read its (translated) program.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view translations' });
  }

  const requested = String(req.query.lang || '').toLowerCase();
  const lang = LANG_CODES.includes(requested) ? requested : LANG_CODES[0];

  const phrases = await glossaryFor(lang);
  const sessions = await Session.find({ event }).sort({ startTime: 1 }).lean();

  res.json({
    language: lang,
    languages: LANGUAGES,
    disclaimer: phrases.disclaimer || 'Translations are illustrative in this demo.',
    phrases,
    sessions: sessions.map((s) => translatedSession(s, lang, phrases))
  });
});

export default router;
