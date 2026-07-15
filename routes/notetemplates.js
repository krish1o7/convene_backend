// ===== CONVENE BACKEND: routes/notetemplates.js =====
// Note Templates — structured note-taking for sessions. The server serves a small
// fixed catalog of templates (Talk notes, Poster notes, Networking notes), each a
// named set of fields. An attendee picks a template, fills in its fields against a
// session, and saves it; saved notes are owner-private (only the user who wrote
// them can read, upsert, or delete them). Saving the same template for the same
// session updates the existing note rather than creating a duplicate. The catalog
// is static data (no randomness), so the field labels the client renders always
// match what the model stored.
import express from 'express';
import mongoose from 'mongoose';
import TemplatedNote from '../models/TemplatedNote.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The static template catalog. Each template is a key, a display name, an SF
// symbol, and an ordered list of fields (key + label + whether it's multiline).
const NOTE_TEMPLATES = [
  {
    key: 'talk',
    name: 'Talk notes',
    symbol: 'mic.fill',
    fields: [
      { key: 'keyIdea', label: 'Key idea', multiline: true },
      { key: 'methods', label: 'Methods', multiline: true },
      { key: 'questions', label: 'Questions', multiline: true },
      { key: 'followUps', label: 'Follow-ups', multiline: true }
    ]
  },
  {
    key: 'poster',
    name: 'Poster notes',
    symbol: 'rectangle.on.rectangle',
    fields: [
      { key: 'contribution', label: 'Contribution', multiline: true },
      { key: 'approach', label: 'Approach', multiline: true },
      { key: 'authorContact', label: 'Author / contact', multiline: false },
      { key: 'followUps', label: 'Follow-ups', multiline: true }
    ]
  },
  {
    key: 'networking',
    name: 'Networking notes',
    symbol: 'person.2.fill',
    fields: [
      { key: 'person', label: 'Who I met', multiline: false },
      { key: 'context', label: 'Where / context', multiline: false },
      { key: 'topics', label: 'What we discussed', multiline: true },
      { key: 'nextStep', label: 'Next step', multiline: true }
    ]
  }
];

const TEMPLATE_BY_KEY = new Map(NOTE_TEMPLATES.map((t) => [t.key, t]));

// Shape a saved note for the client, keyed by `id`. `fields` is coerced to a
// plain object of the chosen template's known keys -> string, so the client never
// has to defend against unexpected shapes.
const noteView = (n) => {
  const template = TEMPLATE_BY_KEY.get(n.templateKey);
  const raw = (n.fields && typeof n.fields === 'object') ? n.fields : {};
  const fields = {};
  if (template) {
    for (const f of template.fields) {
      const v = raw[f.key];
      fields[f.key] = typeof v === 'string' ? v : (v == null ? '' : String(v));
    }
  }
  return {
    id: String(n._id),
    templateKey: n.templateKey,
    templateName: template ? template.name : n.templateKey,
    sessionRef: n.sessionRef || '',
    fields,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt
  };
};

// Keep only the chosen template's known field keys, coerced to trimmed strings.
const sanitizeFields = (template, input) => {
  const out = {};
  const raw = (input && typeof input === 'object') ? input : {};
  for (const f of template.fields) {
    const v = raw[f.key];
    if (typeof v === 'string') out[f.key] = v.slice(0, 4000);
    else if (v != null) out[f.key] = String(v).slice(0, 4000);
    else out[f.key] = '';
  }
  return out;
};

// GET /?event=  — the template catalog plus the signed-in user's saved notes for
// this event, newest first. Owner-scoped: only your own notes come back.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const notes = await TemplatedNote.find({ user: me, event }).sort({ updatedAt: -1 });
  res.json({
    templates: NOTE_TEMPLATES,
    notes: notes.map(noteView)
  });
});

// POST /  {event, templateKey, sessionRef, fields}  — save a filled-in template
// for the signed-in user. Upserts on (user, event, templateKey, sessionRef) so
// re-saving the same template for the same session updates it in place.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, templateKey, sessionRef, fields } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const template = TEMPLATE_BY_KEY.get(templateKey);
  if (!template) {
    return res.status(400).json({ message: 'Unknown template' });
  }

  const safeSessionRef = typeof sessionRef === 'string' ? sessionRef.trim().slice(0, 200) : '';
  const safeFields = sanitizeFields(template, fields);

  // Owner upsert: atomically create-or-update this user's note for the template
  // and session. Scoping the filter to `user` makes the upsert owner-private —
  // it can never touch another user's note even on key collision.
  const note = await TemplatedNote.findOneAndUpdate(
    { user: me, event, templateKey: template.key, sessionRef: safeSessionRef },
    { $set: { fields: safeFields }, $setOnInsert: { user: me, event } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json(noteView(note));
});

// DELETE /:id  — remove a saved note. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid note' });
  }
  const note = await TemplatedNote.findById(req.params.id);
  if (!note) return res.status(404).json({ message: 'Note not found' });

  // Authorization: only the owner may delete their note (prevents IDOR).
  if (String(note.user) !== me) {
    return res.status(403).json({ message: 'Not your note' });
  }

  await note.deleteOne();
  res.json({ ok: true, id: String(note._id) });
});

export default router;
