// ===== CONVENE BACKEND: routes/conflictresolver.js =====
// Agenda Conflict Resolver — a read-only helper that scans the signed-in user's
// saved sessions for an event, finds time-overlaps, and for each clashing pair
// suggests a non-conflicting alternative session in the program (ranked by
// interest-tag overlap). Everything is computed live from existing Session +
// SavedSession/Bookmark data; nothing is persisted. The reads are gated on
// EventMembership because they surface the attendee's own, member-generated
// agenda for the event.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import SavedSession from '../models/SavedSession.js';
import Bookmark from '../models/Bookmark.js';
import EventMembership from '../models/EventMembership.js';
import {
  conflictResolverOverlaps,
  conflictResolverPickAlternative
} from '../models/ConflictResolver.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a session for the client (only the fields the conflict cards need).
const conflictResolverSessionView = (s) => ({
  id: String(s._id),
  title: s.title,
  track: s.track || '',
  room: s.room || '',
  speakers: s.speakers || [],
  tags: s.tags || [],
  startTime: s.startTime,
  endTime: s.endTime
});

// GET /?event=  — the user's overlapping saved sessions for an event, grouped
// into conflict pairs, each with a suggested non-conflicting alternative.
// Returns { conflicts: [...], savedCount } so the client can show a reassuring
// "no conflicts" state that distinguishes "nothing saved" from "all clear".
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: this surfaces the attendee's own agenda for the event, so it
  // requires membership in that event (consistent with member-generated reads).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to check for conflicts' });
  }

  // The full program for this event — both the pool we scan for conflicts and
  // the pool we draw alternatives from.
  const program = await Session.find({ event }).lean();
  const byId = new Map(program.map((s) => [String(s._id), s]));

  // Gather the user's saved sessions for this event from BOTH sources: the
  // dedicated SavedSession agenda rows and any session-kind Bookmarks. We
  // resolve each to the actual Session document (and de-dupe), so a session
  // saved via either path is considered exactly once.
  const savedRows = await SavedSession.find({ user: me }).lean();
  const bookmarkRows = await Bookmark.find({
    user: me,
    event,
    itemType: 'session'
  }).lean();

  const savedSessionIds = new Set();
  for (const row of savedRows) savedSessionIds.add(String(row.session));
  for (const row of bookmarkRows) savedSessionIds.add(String(row.itemId));

  const saved = [];
  for (const id of savedSessionIds) {
    const s = byId.get(id);
    if (s) saved.push(s); // only sessions that belong to THIS event's program
  }
  saved.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // Find every clashing pair of saved sessions (each unordered pair once).
  const conflicts = [];
  for (let i = 0; i < saved.length; i += 1) {
    for (let j = i + 1; j < saved.length; j += 1) {
      const a = saved[i];
      const b = saved[j];
      if (!conflictResolverOverlaps(a, b)) continue;

      // Suggest an alternative for the LATER-starting session of the pair (the
      // one the attendee is more likely to drop), drawn from the full program.
      const [keep, move] =
        new Date(a.startTime) <= new Date(b.startTime) ? [a, b] : [b, a];
      const alt = conflictResolverPickAlternative(move, keep, program);

      conflicts.push({
        id: `${String(a._id)}_${String(b._id)}`,
        first: conflictResolverSessionView(a),
        second: conflictResolverSessionView(b),
        suggestion: alt ? conflictResolverSessionView(alt.session) : null,
        suggestionSharedTags: alt ? alt.sharedTags : 0
      });
    }
  }

  res.json({ conflicts, savedCount: saved.length });
});

export default router;
