// ===== CONVENE BACKEND: routes/contactsexport.js =====
// Contacts Export — let an attendee export the people they've connected with at
// an event (and their private notes) as a shareable contact list. This is a
// read-only aggregation over the signed-in user's OWN connection-related data:
// their private ConnectionNotes (who they met + a memory note) and any accepted
// Connections. Both source collections are read defensively — if a collection is
// absent or empty we simply contribute nothing — so the export always returns a
// (possibly empty) list rather than failing. The response carries the structured
// contacts plus pre-built `vcard`, `csv`, and `json` text strings the client can
// drop straight into a share sheet. Reads of this member-generated content
// require the caller to be a member of the event.
import express from 'express';
import mongoose from 'mongoose';
import ConnectionNote from '../models/ConnectionNote.js';
import Connection from '../models/Connection.js';
import EventMembership from '../models/EventMembership.js';
import ContactsExportLog from '../models/ContactsExportLog.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

const FORMATS = ['vcard', 'csv', 'json'];

// Escape a value for a single CSV cell (quote-wrap, double embedded quotes).
const csvCell = (v) => {
  const s = String(v == null ? '' : v);
  return '"' + s.replace(/"/g, '""') + '"';
};

// Escape a value for a vCard field (per RFC 6350: backslash, comma, semicolon,
// newline). Names/companies/notes are free text so this keeps the card valid.
const vcardEscape = (v) =>
  String(v == null ? '' : v)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

// Build a single vCard block for one contact.
const vcardFor = (c) => {
  const name = vcardEscape(c.name || 'Contact');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${name}`,
    `N:${name};;;;`
  ];
  if (c.company) lines.push(`ORG:${vcardEscape(c.company)}`);
  if (c.note) lines.push(`NOTE:${vcardEscape(c.note)}`);
  lines.push('END:VCARD');
  return lines.join('\n');
};

// Shape one aggregated contact for the client.
const contactView = (c) => ({
  name: c.name,
  company: c.company || '',
  note: c.note || ''
});

// GET /?event=  — aggregate the signed-in user's connection-related data for an
// event into a shareable contact list, plus pre-built vcard/csv/json strings.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: reads of member-generated content require event membership.
  const membership = await EventMembership.findOne({ user: me, event });
  if (!membership) {
    return res.status(403).json({ message: 'Join this event to export your contacts' });
  }

  // Read defensively from each source. The private notes are the richest source
  // (name + company + memory note) and are owner-scoped to `me`.
  const byName = new Map();
  const addContact = (name, company, note) => {
    const display = (name || '').trim();
    if (!display) return;
    const key = display.toLowerCase();
    const existing = byName.get(key);
    if (existing) {
      // Merge: fill in any blank fields from a later, less-detailed source.
      if (!existing.company && company) existing.company = company.trim();
      if (!existing.note && note) existing.note = note.trim();
    } else {
      byName.set(key, {
        name: display,
        company: (company || '').trim(),
        note: (note || '').trim()
      });
    }
  };

  try {
    const notes = await ConnectionNote.find({ user: me, event }).sort({ createdAt: -1 });
    for (const n of notes) addContact(n.personName, n.company, n.note);
  } catch {
    // ConnectionNote unavailable — contribute nothing.
  }

  // Accepted connections (either direction) contribute the other person's name.
  try {
    const links = await Connection.find({
      event,
      status: 'accepted',
      $or: [{ requester: me }, { recipient: me }]
    })
      .populate('requester', 'name affiliation company')
      .populate('recipient', 'name affiliation company');
    const meStr = String(me);
    for (const link of links) {
      const other =
        link.requester && String(link.requester._id || link.requester) === meStr
          ? link.recipient
          : link.requester;
      if (other && other.name) {
        addContact(other.name, other.affiliation || other.company || '', '');
      }
    }
  } catch {
    // Connection unavailable — contribute nothing.
  }

  const contacts = Array.from(byName.values())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(contactView);

  // Pre-build the shareable text payloads.
  const vcard = contacts.map(vcardFor).join('\n');
  const csvHeader = ['Name', 'Company', 'Note'].map(csvCell).join(',');
  const csvRows = contacts.map((c) => [c.name, c.company, c.note].map(csvCell).join(','));
  const csv = [csvHeader, ...csvRows].join('\n');
  const json = JSON.stringify(contacts, null, 2);

  res.json({
    count: contacts.length,
    contacts,
    vcard,
    csv,
    json
  });
});

// POST /log  {event, format, contactCount}  — record that an export happened.
// Owner-scoped audit only; does not mutate any source collection. Membership is
// required (you can only export contacts for an event you've joined).
router.post('/log', async (req, res) => {
  const me = req.user._id;
  const { event, format, contactCount } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const membership = await EventMembership.findOne({ user: me, event });
  if (!membership) {
    return res.status(403).json({ message: 'Join this event to export your contacts' });
  }

  const safeFormat = FORMATS.includes(format) ? format : 'json';
  const n = Number(contactCount);
  const safeCount = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;

  const log = await ContactsExportLog.create({
    user: me,
    event,
    format: safeFormat,
    contactCount: safeCount
  });

  res.json({
    id: String(log._id),
    format: log.format,
    contactCount: log.contactCount,
    createdAt: log.createdAt
  });
});

export default router;
