// ===== CONVENE BACKEND: routes/support.js =====
// Help & Support: a hardcoded FAQ for the app (public — no event context, no
// auth needed) plus an authenticated ticket desk. Filing a ticket records it
// against the signed-in user and the given event, and pings the user back with
// a confirmation notification so they know it landed. `/me` lists their tickets
// newest-first across all events.
//
// NOTE: `/faq` is mounted BEFORE the auth gate on purpose so the FAQ renders
// even on the login/help screens where no token exists. Everything below the
// `router.use(authMiddleware)` line requires a bearer token.
import express from 'express';
import mongoose from 'mongoose';
import SupportTicket from '../models/SupportTicket.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();

// Static, hand-curated FAQ for the conference app. Returned as [{q,a}].
const FAQ = [
  {
    q: 'How do I join an event?',
    a: 'Tap "Switch event" in Settings, then enter the join code printed on your badge or sent in your registration email. Once joined, the agenda, map, and networking features unlock for that event.'
  },
  {
    q: 'How do I build my personal agenda?',
    a: 'Open any session and tap the bookmark icon to save it. Saved sessions appear in your Agenda tab, and we will remind you a few minutes before each one starts.'
  },
  {
    q: 'Why am I not getting notifications?',
    a: 'First make sure notifications are enabled for Convene in your iOS Settings. Inside the app you can also mute specific categories under Notification preferences — check that the category you expect is not muted.'
  },
  {
    q: 'How does networking and connecting with attendees work?',
    a: 'Browse attendees in the Network tab and send a connection request. Once they accept, you can exchange messages and set up meetings. Your interests help us suggest people worth meeting.'
  },
  {
    q: 'Can I message speakers or other attendees directly?',
    a: 'Yes — once you are connected with someone you can open a direct conversation from their profile or the Messages screen. Speakers may limit messages depending on the event settings.'
  },
  {
    q: 'How do I scan or visit sponsor booths?',
    a: 'Open a sponsor from the Sponsors tab and tap "Visit booth" to log your visit. You can also share your details as a lead so the sponsor can follow up after the event.'
  },
  {
    q: 'Is my data private?',
    a: 'Your profile is only visible to other attendees of events you have joined. Leads are shared with a sponsor only when you explicitly tap "Share". You can edit or clear your profile details any time from Settings.'
  },
  {
    q: 'The app is not loading data — what should I do?',
    a: 'Check your wifi or mobile connection first. If it persists, confirm the server URL in Settings is correct, then fully close and reopen the app. Still stuck? File a ticket below and our team will help.'
  }
];

// GET /faq — public, hardcoded conference-app FAQ. Mounted before the auth gate.
router.get('/faq', (_req, res) => {
  res.json(FAQ);
});

// Everything below requires authentication.
router.use(authMiddleware);

// Shape a ticket for the client.
const ticketView = (t) => ({
  id: String(t._id),
  event: String(t.event),
  subject: t.subject,
  body: t.body,
  status: t.status,
  createdAt: t.createdAt
});

// POST /  {event, subject, body} — open a new support ticket and confirm.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, subject, body } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!subject || !subject.trim()) return res.status(400).json({ message: 'Subject required' });
  if (!body || !body.trim()) return res.status(400).json({ message: 'Message required' });

  const ticket = await SupportTicket.create({
    user: me,
    event,
    subject: subject.trim(),
    body: body.trim(),
    status: 'open'
  });

  // Let the attendee know their ticket was received.
  await createNotification(me, {
    eventId: event,
    title: 'Support ticket received',
    body: `We got your message "${subject.trim().slice(0, 80)}" and will follow up soon.`,
    category: 'system',
    sourceType: 'supportTicket',
    sourceId: String(ticket._id)
  });

  res.json(ticketView(ticket));
});

// GET /me — my tickets across all events, newest first.
router.get('/me', async (req, res) => {
  const tickets = await SupportTicket.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(tickets.map(ticketView));
});

export default router;
