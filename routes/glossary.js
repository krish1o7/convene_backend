// ===== CONVENE BACKEND: routes/glossary.js =====
// Glossary — a searchable reference of an event's field terms and acronyms.
// Entries are organizer-curated reference content, so reading the glossary
// requires being a member of the event (gating reads of event content). The list
// is returned alphabetically by term and can be narrowed with a case-insensitive
// search that matches across the term, its acronym, and the definition.
import express from 'express';
import mongoose from 'mongoose';
import GlossaryTerm from '../models/GlossaryTerm.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a glossary term for the client.
const termView = (t) => ({
  id: String(t._id),
  term: t.term,
  acronym: t.acronym || '',
  definition: t.definition,
  category: t.category || '',
  createdAt: t.createdAt
});

// Escape a user-supplied search string so it can be used safely inside a RegExp.
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /?event=<id>&q=<optional>  — an event's glossary terms, alphabetical by
// term, optionally narrowed by a case-insensitive search across term/acronym/
// definition. Reading requires membership of the event.
router.get('/', async (req, res) => {
  const { event, q } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may read its glossary.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its glossary' });
  }

  const filter = { event };
  if (q && q.trim()) {
    const rx = new RegExp(escapeRegExp(q.trim()), 'i');
    filter.$or = [{ term: rx }, { acronym: rx }, { definition: rx }];
  }

  const terms = await GlossaryTerm.find(filter).collation({ locale: 'en', strength: 2 }).sort({ term: 1 });
  res.json(terms.map(termView));
});

export default router;
