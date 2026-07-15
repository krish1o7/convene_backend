// ===== CONVENE BACKEND: routes/citations.js =====
// Citation Capture & Export: an attendee's personal library of saved citations
// for papers/sessions. List your saved citations, save a new one (we derive a
// BibTeX-style slug key from the first author + year + title), delete one you
// own, and export the whole library as BibTeX or RIS plain text for dropping
// into a reference manager. Everything here is strictly user-scoped — you only
// ever see and touch your own citations.
import express from 'express';
import mongoose from 'mongoose';
import Citation from '../models/Citation.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a citation for the client, keyed by `id`.
const citationView = (c) => ({
  id: String(c._id),
  title: c.title,
  authors: c.authors || '',
  year: c.year || '',
  venue: c.venue || '',
  session: c.session ? String(c.session) : null,
  event: String(c.event),
  key: c.key || '',
  createdAt: c.createdAt
});

// Build a stable BibTeX-ish citation key from the first author surname + year +
// first significant title word, e.g. "smith2026systems". Falls back gracefully
// when fields are missing so every entry still gets a usable handle.
const slugify = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const deriveKey = ({ authors, year, title }, fallback) => {
  const firstAuthor = (authors || '').split(/[,;&]/)[0] || '';
  const parts = firstAuthor.trim().split(/\s+/).filter(Boolean);
  const surname = slugify(parts.length ? parts[parts.length - 1] : '');
  const yr = slugify(year);
  const firstWord = slugify((title || '').split(/\s+/).find((w) => slugify(w).length > 2) || '');
  const key = `${surname}${yr}${firstWord}`;
  return key || slugify(fallback) || 'citation';
};

// Escape a value for BibTeX braces and collapse newlines.
const bibField = (v) => (v || '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

// One BibTeX entry. We use @misc since attendees capture talks/papers loosely.
const toBibtex = (c) =>
  [
    `@misc{${c.key || deriveKey(c, c.title)},`,
    `  title = {${bibField(c.title)}},`,
    c.authors ? `  author = {${bibField(c.authors)}},` : null,
    c.year ? `  year = {${bibField(c.year)}},` : null,
    c.venue ? `  howpublished = {${bibField(c.venue)}},` : null,
    `}`
  ]
    .filter(Boolean)
    .join('\n');

// One RIS entry (GEN type — generic, accepted everywhere).
const toRis = (c) =>
  [
    'TY  - GEN',
    `TI  - ${(c.title || '').replace(/\s+/g, ' ').trim()}`,
    c.authors ? `AU  - ${c.authors.replace(/\s+/g, ' ').trim()}` : null,
    c.year ? `PY  - ${c.year.trim()}` : null,
    c.venue ? `T2  - ${c.venue.replace(/\s+/g, ' ').trim()}` : null,
    'ER  - '
  ]
    .filter(Boolean)
    .join('\n');

// GET /  — the signed-in user's saved citations, newest first.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const citations = await Citation.find({ user: me }).sort({ createdAt: -1 });
  res.json(citations.map(citationView));
});

// POST /  {title, authors, year, venue, session, event}  — save a citation to my
// library. Title and a valid event are required; the slug key is derived.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { title, authors, year, venue, session, event } = req.body || {};
  if (!title || !title.trim()) return res.status(400).json({ message: 'Title required' });
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (session && !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Invalid session' });
  }

  const key = deriveKey({ authors, year, title }, title);
  const citation = await Citation.create({
    user: me,
    event,
    session: session || undefined,
    title: title.trim(),
    authors: (authors || '').trim(),
    year: (year || '').trim(),
    venue: (venue || '').trim(),
    key
  });
  res.json(citationView(citation));
});

// GET /export?format=bibtex|ris  — the whole library as a plain-text file body.
// Defaults to BibTeX. Returns text/plain so the client can hand it straight to a
// share sheet or save it as a .bib/.ris file.
router.get('/export', async (req, res) => {
  const me = req.user._id;
  const format = (req.query.format || 'bibtex').toString().toLowerCase();
  const citations = await Citation.find({ user: me }).sort({ createdAt: -1 });

  const render = format === 'ris' ? toRis : toBibtex;
  const text = citations.map((c) => render(c)).join('\n\n');

  res.type('text/plain').send(text);
});

// DELETE /:id  — remove a citation from my library (owner only).
router.delete('/:id', async (req, res) => {
  const me = req.user._id;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid citation' });
  }
  const citation = await Citation.findById(req.params.id);
  if (!citation) return res.status(404).json({ message: 'Citation not found' });
  if (String(citation.user) !== String(me)) {
    return res.status(403).json({ message: 'Not your citation' });
  }
  await citation.deleteOne();
  res.json({ ok: true, id: String(citation._id) });
});

export default router;
