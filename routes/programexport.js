// ===== CONVENE BACKEND: routes/programexport.js =====
// A printable, plain-text export of an event's full program. The program is the
// event's sessions, grouped by day and ordered by start time, rendered as a
// human-readable schedule that an attendee can share, AirDrop, or print.
//
// No new model: this is a read-only projection over the existing Session schema.
import express from 'express';
import Session from '../models/Session.js';
import Event from '../models/Event.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Two-digit, locale-stable HH:MM in the server's time zone.
const hhmm = (date) => {
  const d = new Date(date);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

// A long, human day heading, e.g. "Monday, June 23, 2025".
const dayHeading = (date) =>
  new Date(date).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

// A stable per-day bucket key (year-month-day) used to group sessions.
const dayKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

// Render one session line: "HH:MM  Title — Track — Room — Speakers".
// Empty fields are dropped so a bare session still reads cleanly.
const sessionLine = (s) => {
  const parts = [s.title];
  if (s.track && s.track.trim()) parts.push(s.track.trim());
  if (s.room && s.room.trim()) parts.push(s.room.trim());
  if (Array.isArray(s.speakers) && s.speakers.length) parts.push(s.speakers.join(', '));
  return `${hhmm(s.startTime)}  ${parts.join(' — ')}`;
};

// GET /api/programexport/text?event=
// The full program as text/plain: a title banner, then sessions grouped under a
// heading per day, each session on its own "HH:MM  Title — Track — Room — Speakers"
// line. Designed to be opened in a share sheet or pasted into an email.
router.get('/text', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event is required' });

  const [ev, sessions] = await Promise.all([
    Event.findById(event).lean().catch(() => null),
    Session.find({ event }).sort({ startTime: 1, title: 1 })
  ]);

  const lines = [];
  lines.push(ev?.name ? `${ev.name} — Program` : 'Conference Program');
  lines.push('='.repeat(Math.max(8, lines[0].length)));
  lines.push('');

  if (!sessions.length) {
    lines.push('No sessions have been scheduled yet.');
    res.type('text/plain').send(lines.join('\n'));
    return;
  }

  // Group the (already start-time-sorted) sessions into per-day buckets,
  // preserving chronological order of both the days and the sessions within.
  const days = [];
  const byKey = new Map();
  for (const s of sessions) {
    const k = dayKey(s.startTime);
    if (!byKey.has(k)) {
      const bucket = { heading: dayHeading(s.startTime), items: [] };
      byKey.set(k, bucket);
      days.push(bucket);
    }
    byKey.get(k).items.push(s);
  }

  days.forEach((day, idx) => {
    if (idx > 0) lines.push('');
    lines.push(day.heading);
    lines.push('-'.repeat(day.heading.length));
    for (const s of day.items) lines.push(sessionLine(s));
  });

  lines.push('');
  res.type('text/plain').send(lines.join('\n'));
});

export default router;
