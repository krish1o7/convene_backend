// ===== CONVENE BACKEND: routes/livecaptionstranslated.js =====
// Live Captions (Translated) — the same running session transcript served by the
// English-only captions feature, but each line is additionally rendered in a
// chosen language. The translation here is ILLUSTRATIVE: rather than calling an
// external translation API, each line's translated text is the original text with
// a '[lang] ' prefix, so the UI can demonstrate the bilingual layout end-to-end
// without a third-party dependency. Reading a session's transcript requires
// EventMembership (the captions are member-generated, organizer-authored content
// for the event), and the language preference saved/read here is owner-private to
// the signed-in attendee. If no session is given, the event's earliest session is
// used so the screen always has something to show.
import express from 'express';
import mongoose from 'mongoose';
import TranscriptLine from '../models/TranscriptLine.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import LiveCaptionsTranslatedPref from '../models/LiveCaptionsTranslatedPref.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The languages the translated captions can be displayed in. `en` is the source
// language (its "translation" is just the original text).
const LIVE_CAPTIONS_TRANSLATED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' }
];

const liveCaptionsTranslatedLangCodes = LIVE_CAPTIONS_TRANSLATED_LANGUAGES.map((l) => l.code);

// Normalize a requested language code to one we support, defaulting to English.
const liveCaptionsTranslatedNormalizeLang = (lang) =>
  liveCaptionsTranslatedLangCodes.includes(lang) ? lang : 'en';

// Produce the illustrative translated rendering of a line. For English we return
// the text unchanged; for any other supported language we prefix '[lang] ' to
// make the chosen-language layout visible without an external translation API.
const liveCaptionsTranslatedRender = (text, lang) =>
  lang === 'en' ? text : `[${lang}] ${text}`;

// Shape a transcript line for the client: the original text plus its translated
// rendering in the requested language, keyed by `id`.
const liveCaptionsTranslatedLineView = (l, lang) => ({
  id: String(l._id),
  speaker: l.speaker || '',
  original: l.text,
  translated: liveCaptionsTranslatedRender(l.text, lang),
  lang,
  ts: l.ts
});

// GET /?event=&session=&lang=
// Returns the chosen session's transcript with each line translated into `lang`,
// the resolved session, the saved language preference, the list of supported
// languages, and a note that translation is illustrative. If `session` is omitted
// the event's earliest session is used; if no session exists, an empty payload is
// returned (so the client can show an empty state rather than error).
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session, lang } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only attendees of this event may read its captions, since the
  // transcript is member-generated content scoped to the event.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view translated captions' });
  }

  const chosenLang = liveCaptionsTranslatedNormalizeLang(lang);

  // Resolve the session: an explicit one if valid and in this event, otherwise
  // the event's earliest session as a sensible default.
  let resolved = null;
  if (session && mongoose.isValidObjectId(session)) {
    const s = await Session.findOne({ _id: session, event });
    if (s) resolved = s;
  }
  if (!resolved) {
    resolved = await Session.findOne({ event }).sort({ startTime: 1 });
  }

  // The attendee's saved language preference for this event (owner-private).
  const pref = await LiveCaptionsTranslatedPref.findOne({ user: req.user._id, event });

  const base = {
    languages: LIVE_CAPTIONS_TRANSLATED_LANGUAGES,
    lang: chosenLang,
    savedLang: pref ? pref.lang : null,
    note: 'Translations are illustrative — generated on-device for demonstration, not by a translation service.'
  };

  if (!resolved) {
    return res.json({ ...base, session: null, lines: [] });
  }

  const lines = await TranscriptLine.find({ session: resolved._id }).sort({ ts: 1 });
  res.json({
    ...base,
    session: { id: String(resolved._id), title: resolved.title, startTime: resolved.startTime },
    lines: lines.map((l) => liveCaptionsTranslatedLineView(l, chosenLang))
  });
});

// GET /sessions?event=  — the event's sessions (earliest first) so the client can
// let the attendee switch which session's captions they're translating. Requires
// membership for the same reason the captions themselves do.
router.get('/sessions', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view translated captions' });
  }
  const sessions = await Session.find({ event }).sort({ startTime: 1 });
  res.json(
    sessions.map((s) => ({ id: String(s._id), title: s.title, startTime: s.startTime }))
  );
});

// POST /pref  {event, lang}  — save the attendee's preferred caption language for
// an event. Owner-private: the row is keyed to the signed-in user, upserted in
// place so re-choosing a language overwrites rather than duplicates.
router.post('/pref', async (req, res) => {
  const { event, lang } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const chosenLang = liveCaptionsTranslatedNormalizeLang(lang);

  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to save a caption language' });
  }

  const pref = await LiveCaptionsTranslatedPref.findOneAndUpdate(
    { user: req.user._id, event },
    { $set: { lang: chosenLang } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json({ event: String(pref.event), lang: pref.lang });
});

export default router;
