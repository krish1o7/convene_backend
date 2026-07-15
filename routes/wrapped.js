// ===== CONVENE BACKEND: routes/wrapped.js =====
// Conference Wrapped — a personal, shareable "year in review" for one attendee at
// one event. The single GET endpoint computes the signed-in user's numbers live
// from the collections they already populate (saved sessions, session check-ins,
// connections, private notes, earned badges, tips of thanks, booth passport
// stamps, bookmarks, and questions asked) and derives a couple of playful labels
// (a "persona" from their biggest signal, plus a headline). Nothing is cached:
// re-reading reflects whatever the attendee has done so far, so the card updates
// live. Every collection is read defensively — if a model isn't registered in
// this deployment, that stat simply reads 0 rather than failing the whole card.
//
// SECURITY: the numbers are the signed-in user's own activity (owner-scoped), so
// every count is filtered by `user: req.user._id`. We still require the caller to
// be a member of the event before computing anything — Wrapped is member-only
// content and an event you have not joined has no Wrapped for you.
import express from 'express';
import mongoose from 'mongoose';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Resolve a model by name without throwing if it isn't registered in this
// deployment. Returns null when absent so each stat can fall back to 0.
const wrappedModel = (name) => {
  try {
    return mongoose.model(name);
  } catch {
    return null;
  }
};

// Count documents for a (possibly absent) model with a query, defensively. Any
// model that isn't registered — or any count that errors — contributes 0 rather
// than failing the whole Wrapped card.
const wrappedCount = async (name, query) => {
  const Model = wrappedModel(name);
  if (!Model) return 0;
  try {
    const n = await Model.countDocuments(query);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
};

// Distinct-value count for a (possibly absent) model — used for "speakers
// thanked", where the same speaker may receive several tips.
const wrappedDistinctCount = async (name, field, query) => {
  const Model = wrappedModel(name);
  if (!Model) return 0;
  try {
    const values = await Model.distinct(field, query);
    return Array.isArray(values) ? values.length : 0;
  } catch {
    return 0;
  }
};

// Derive a persona from the attendee's biggest signal. Ordered so that, on ties,
// the more social/active signal wins — the persona is meant to feel flattering.
// Always returns a label, even for an all-zero (brand-new) attendee.
const wrappedPersona = (stats) => {
  const candidates = [
    { key: 'connectionsMade',  value: stats.connectionsMade,  title: 'The Connector',   blurb: 'You came to meet people — and you did.' },
    { key: 'sessionsCheckedIn', value: stats.sessionsCheckedIn, title: 'The Front-Rower', blurb: 'You showed up, room after room.' },
    { key: 'notesTaken',       value: stats.notesTaken,       title: 'The Scholar',     blurb: 'Pen always out, capturing every insight.' },
    { key: 'questionsAsked',   value: stats.questionsAsked,   title: 'The Curious Mind', blurb: 'You kept the speakers on their toes.' },
    { key: 'tipsGiven',        value: stats.tipsGiven,        title: 'The Generous One', blurb: 'You made sure speakers felt the love.' },
    { key: 'badgesEarned',     value: stats.badgesEarned,     title: 'The Achiever',    blurb: 'Badge by badge, you collected it all.' },
    { key: 'boothsVisited',    value: stats.boothsVisited,    title: 'The Explorer',    blurb: 'No corner of the expo went unseen.' },
    { key: 'sessionsSaved',    value: stats.sessionsSaved,    title: 'The Planner',     blurb: 'Your agenda was a work of art.' }
  ];

  const top = candidates.reduce(
    (best, c) => (c.value > best.value ? c : best),
    { key: 'newcomer', value: 0, title: 'The Newcomer', blurb: 'Your story is just getting started — dive in!' }
  );
  return { persona: top.title, personaBlurb: top.blurb, personaKey: top.key };
};

// GET /api/wrapped?event=<id>  — the signed-in user's personal Wrapped for an
// event, computed live. Owner-scoped numbers; event membership required.
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: Wrapped is member-only — you can only see your story for an
  // event you have actually joined.
  const member = await EventMembership.findOne({ user: me, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to see your Wrapped' });
  }

  // Several collections (saved sessions, notes) reference a session but not the
  // event, so they can't be filtered by event directly without a join. We scope
  // them to this event by first resolving the event's session ids, then counting
  // the user's rows that point at one of those sessions. If the Session model is
  // absent, the session-scoped ids fall back to empty and those stats read 0.
  let sessionIds = [];
  const Session = wrappedModel('Session');
  if (Session) {
    try {
      const sessions = await Session.find({ event }).select('_id').lean();
      sessionIds = sessions.map((s) => s._id);
    } catch {
      sessionIds = [];
    }
  }
  const inEventSessions = { $in: sessionIds };

  const [
    sessionsSaved,
    sessionsCheckedIn,
    connectionsMade,
    notesTaken,
    badgesEarned,
    tipsGiven,
    speakersThanked,
    boothsVisited,
    bookmarksSaved,
    questionsAsked
  ] = await Promise.all([
    // Sessions added to the personal agenda for this event.
    sessionIds.length
      ? wrappedCount('SavedSession', { user: me, session: inEventSessions })
      : Promise.resolve(0),
    // Verified session attendance (the event is denormalized on the row).
    wrappedCount('SessionCheckin', { user: me, event }),
    // Accepted connections involving the user, either side of the handshake.
    wrappedCount('Connection', {
      status: 'accepted',
      $or: [{ requester: me }, { recipient: me }]
    }),
    // Private notes taken against this event's sessions.
    sessionIds.length
      ? wrappedCount('Note', { user: me, session: inEventSessions })
      : Promise.resolve(0),
    // Badges unlocked at this event.
    wrappedCount('EarnedBadge', { user: me, event }),
    // Symbolic tips of thanks the user sent at this event.
    wrappedCount('SpeakerTip', { event, fromUser: me }),
    // Distinct speakers the user thanked (a tip jar can hit one speaker twice).
    wrappedDistinctCount('SpeakerTip', 'speakerName', { event, fromUser: me }),
    // Sponsor booths stamped in the exhibitor passport.
    wrappedCount('PassportStamp', { user: me, event }),
    // Items bookmarked across this event.
    wrappedCount('Bookmark', { user: me, event }),
    // Audience questions the user asked at this event's sessions.
    sessionIds.length
      ? wrappedCount('Question', { askedBy: me, session: inEventSessions })
      : Promise.resolve(0)
  ]);

  const stats = {
    sessionsSaved,
    sessionsCheckedIn,
    connectionsMade,
    notesTaken,
    badgesEarned,
    tipsGiven,
    speakersThanked,
    boothsVisited,
    bookmarksSaved,
    questionsAsked
  };

  // A single round-number summary the card can lead with.
  const totalActions =
    sessionsSaved + sessionsCheckedIn + connectionsMade + notesTaken +
    badgesEarned + tipsGiven + boothsVisited + bookmarksSaved + questionsAsked;

  const { persona, personaBlurb, personaKey } = wrappedPersona(stats);

  // A playful headline that scales with how active the attendee has been.
  let headline;
  if (totalActions === 0) {
    headline = 'Your conference is a blank page — go make some memories!';
  } else if (totalActions < 10) {
    headline = "You're just getting warmed up.";
  } else if (totalActions < 30) {
    headline = "You've been busy — and it shows.";
  } else {
    headline = "What a conference. You did it all.";
  }

  res.json({
    event: String(event),
    ...stats,
    totalActions,
    persona,
    personaKey,
    personaBlurb,
    headline,
    // Surfaced so the UI can honestly say "updates live as you go".
    computedAt: new Date()
  });
});

export default router;
