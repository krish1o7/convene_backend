// ===== CONVENE BACKEND: routes/calendar.js =====
// Calendar export: turn the signed-in user's saved sessions for an event into
// an iCalendar (.ics) file that any calendar app can import.
import express from 'express';
import SavedSession from '../models/SavedSession.js';
import Session from '../models/Session.js';
import Event from '../models/Event.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Fold long iCalendar lines at 75 octets per RFC 5545 (continuation = CRLF + space).
const fold = (line) => {
  const out = [];
  let s = line;
  while (s.length > 73) {
    out.push(s.slice(0, 73));
    s = ' ' + s.slice(73);
  }
  out.push(s);
  return out.join('\r\n');
};

// Escape TEXT values per RFC 5545 (commas, semicolons, backslashes, newlines).
const esc = (v = '') =>
  String(v)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

// Format a Date as a UTC iCalendar timestamp: 20260625T143000Z.
const dt = (date) => new Date(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

// GET /api/calendar/agenda.ics?event=<id>
// Returns a text/calendar VCALENDAR with one VEVENT per saved session.
router.get('/agenda.ics', async (req, res) => {
  const { event } = req.query;

  const saved = await SavedSession.find({ user: req.user._id }).populate('session');
  let sessions = saved.map((s) => s.session).filter(Boolean);
  if (event) sessions = sessions.filter((s) => String(s.event) === String(event));
  sessions.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  const ev = event ? await Event.findById(event) : null;
  const calName = ev ? `${ev.name} — My Agenda` : 'My Agenda';
  const stamp = dt(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Convene//Conference App//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    fold(`X-WR-CALNAME:${esc(calName)}`)
  ];

  for (const s of sessions) {
    lines.push('BEGIN:VEVENT');
    lines.push(fold(`UID:session-${s._id}-user-${req.user._id}@convene`));
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${dt(s.startTime)}`);
    lines.push(`DTEND:${dt(s.endTime)}`);
    lines.push(fold(`SUMMARY:${esc(s.title)}`));
    if (s.room) lines.push(fold(`LOCATION:${esc(s.room)}`));
    const descParts = [];
    if (s.track) descParts.push(`Track: ${s.track}`);
    if (Array.isArray(s.speakers) && s.speakers.length) descParts.push(`Speakers: ${s.speakers.join(', ')}`);
    if (s.abstract) descParts.push(s.abstract);
    if (descParts.length) lines.push(fold(`DESCRIPTION:${esc(descParts.join('\n'))}`));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  const body = lines.join('\r\n') + '\r\n';

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="agenda.ics"');
  res.send(body);
});

export default router;
