// ===== CONVENE BACKEND: routes/safety.js =====
// Code of Conduct & Safety. Three surfaces:
//   GET  /conduct          — the static code-of-conduct text plus a list of
//                            safety contacts (constants below; no auth-state
//                            needed beyond being signed in).
//   POST /report           — file a confidential incident report. Reports are
//                            stored only; nobody is notified publicly. Filing
//                            anonymously deliberately drops the reporter link so
//                            the stored document cannot be traced back.
//   GET  /reports?event=   — organizer-only triage list for an event, gated on
//                            the EventMembership role so organizing one event
//                            never reveals another's reports.
import express from 'express';
import mongoose from 'mongoose';
import IncidentReport from '../models/IncidentReport.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The controlled vocabulary for report categories. Keep in lockstep with iOS.
const CATEGORIES = ['harassment', 'safety', 'accessibility', 'other'];

// The published code of conduct — static text served to every attendee. Broken
// into sections so the client can render them as expandable rows.
const CODE_OF_CONDUCT = {
  title: 'Code of Conduct',
  summary:
    'Convene is dedicated to providing a harassment-free, inclusive experience for everyone. We do not tolerate harassment of participants in any form.',
  sections: [
    {
      heading: 'Our pledge',
      body: 'We are committed to making participation in this event a respectful and welcoming experience for all, regardless of gender, gender identity, age, sexual orientation, disability, physical appearance, body size, race, ethnicity, nationality, religion, or career stage.'
    },
    {
      heading: 'Expected behavior',
      body: 'Be considerate, respectful, and collaborative. Communicate openly with respect for others, critiquing ideas rather than people. Be mindful of your surroundings and of your fellow participants.'
    },
    {
      heading: 'Unacceptable behavior',
      body: 'Harassment includes offensive comments, intimidation, stalking, unwanted photography or recording, sustained disruption of talks, inappropriate physical contact, and unwelcome attention. Anyone asked to stop such behavior is expected to comply immediately.'
    },
    {
      heading: 'Reporting',
      body: 'If you experience or witness unacceptable behavior, or have any other concerns, please report it. You may file a confidential report in this app, or contact a member of the safety team directly. All reports are handled discreetly.'
    },
    {
      heading: 'Consequences',
      body: 'Participants asked to stop any harassing behavior are expected to comply immediately. Organizers may take any action they deem appropriate, including warning the offender or expulsion from the event with no refund.'
    }
  ]
};

// Safety contacts shown alongside the conduct text. `phone` / `email` let the
// client render tappable call/mail links; either may be empty.
const SAFETY_CONTACTS = [
  {
    name: 'Emergency Services',
    role: 'Police / Fire / Medical',
    phone: '911',
    email: '',
    note: 'For any immediate danger or medical emergency, call first.'
  },
  {
    name: 'Conference Safety Team',
    role: 'On-site organizers',
    phone: '+1-555-0142',
    email: 'safety@convene.events',
    note: 'Reachable throughout event hours for any conduct or safety concern.'
  },
  {
    name: 'Venue Security',
    role: 'Venue desk',
    phone: '+1-555-0188',
    email: '',
    note: 'For building access, lost items, and on-premises incidents.'
  }
];

// Is this user an organizer of the given event? Triage is gated on the
// EventMembership role, so organizing one event never reveals another's reports.
async function isOrganizer(userId, eventId) {
  if (!eventId) return false;
  const membership = await EventMembership.findOne({
    user: userId,
    event: eventId,
    role: 'organizer'
  });
  return !!membership;
}

// Shape a report for the organizer triage list. Projected object → serializes as
// `id`, not `_id`. Anonymous reports never expose a reporter name.
const reportView = (r) => ({
  id: String(r._id),
  category: r.category,
  description: r.description,
  location: r.location || '',
  status: r.status,
  anonymous: !!r.anonymous,
  reporterName: r.anonymous
    ? 'Anonymous'
    : r.reporter && r.reporter.name
      ? r.reporter.name
      : 'Unknown',
  createdAt: r.createdAt
});

// GET /conduct  — the static code of conduct and safety contacts. Always the
// same payload; served to any signed-in attendee.
router.get('/conduct', async (_req, res) => {
  res.json({ conduct: CODE_OF_CONDUCT, contacts: SAFETY_CONTACTS });
});

// POST /report  {event, category, description, location, anonymous}
// File a confidential incident report. Stored only — nobody is notified
// publicly. When `anonymous` is true we drop the reporter link entirely so the
// stored document carries no trace of who filed it.
router.post('/report', async (req, res) => {
  const { event, category, description, location, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!description || !description.trim()) {
    return res.status(400).json({ message: 'A description is required' });
  }

  const cat = CATEGORIES.includes(category) ? category : 'other';
  const isAnon = anonymous === true;

  const report = await IncidentReport.create({
    event,
    // Deliberately omit the reporter when filing anonymously.
    reporter: isAnon ? null : req.user._id,
    category: cat,
    description: description.trim(),
    location: (location || '').trim(),
    anonymous: isAnon,
    status: 'open'
  });

  // Confirm receipt without echoing anything that could identify the reporter.
  res.json({ ok: true, id: String(report._id), status: report.status });
});

// GET /reports?event=  — organizer-only triage list for an event, newest first.
router.get('/reports', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!(await isOrganizer(req.user._id, event))) {
    return res.status(403).json({ message: 'Organizer access required' });
  }

  const reports = await IncidentReport.find({ event })
    .sort({ createdAt: -1 })
    .populate('reporter', 'name');
  res.json(reports.map((r) => reportView(r)));
});

export default router;
