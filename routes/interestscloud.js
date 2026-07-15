// ===== CONVENE BACKEND: routes/interestscloud.js =====
// Interests Cloud — a live, read-only aggregate of the trending interests/topics
// among an event's attendees. The cloud is computed on demand by walking the
// event's memberships (EventMembership) to their Users and tallying each User's
// `interests` array. The response is a ranked list of { interest, count } sorted
// by popularity, plus the requesting user's own interests (so the client can
// visually accent the topics they share) and the number of attendees the cloud
// was aggregated from.
//
// SECURITY: this reads member-generated content (other attendees' interests), so
// the requester must themselves be a member of the event — otherwise they could
// scrape the interest profiles of events they have not joined. Only the
// aggregate counts are returned; individual attendee->interest links are never
// exposed.
import express from 'express';
import mongoose from 'mongoose';
import EventMembership from '../models/EventMembership.js';
import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Normalize an interest label for tallying: trim and collapse case so
// "Machine Learning" and "machine learning" count as one, while keeping a
// human-readable display form (the first spelling seen).
const interestKey = (s) => String(s || '').trim().toLowerCase();

// GET /?event=<id>
// Returns { memberCount, mine, cloud } where:
//   memberCount = number of attendees the cloud was aggregated from
//   mine        = the requesting user's own interests (normalized display form)
//   cloud       = [{ interest, count }] sorted by count desc, then label asc
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: only members of the event may read its attendees' interests.
  const me = await EventMembership.findOne({ user: req.user._id, event });
  if (!me) {
    return res.status(403).json({ message: 'Join this event to see its interests cloud' });
  }

  // Gather the event's members and pull each one's interests.
  const memberships = await EventMembership.find({ event }).populate('user', 'interests');

  // Tally interests across members. We key by a normalized form to merge
  // case/spacing variants, but keep the first display spelling we encounter.
  const tally = new Map(); // key -> { interest, count }
  let memberCount = 0;
  for (const m of memberships) {
    if (!m.user) continue;
    memberCount += 1;
    const interests = Array.isArray(m.user.interests) ? m.user.interests : [];
    // De-dupe within a single user so one person can't inflate a count.
    const seen = new Set();
    for (const raw of interests) {
      const key = interestKey(raw);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const display = String(raw).trim();
      const entry = tally.get(key);
      if (entry) {
        entry.count += 1;
      } else {
        tally.set(key, { interest: display, count: 1 });
      }
    }
  }

  // The requesting user's own interests (normalized display form), used by the
  // client to accent the topics they share with the crowd.
  const meUser = await User.findById(req.user._id).select('interests');
  const mineRaw = meUser && Array.isArray(meUser.interests) ? meUser.interests : [];
  const mineSeen = new Set();
  const mine = [];
  for (const raw of mineRaw) {
    const key = interestKey(raw);
    if (!key || mineSeen.has(key)) continue;
    mineSeen.add(key);
    mine.push(String(raw).trim());
  }

  // Rank: most popular first, ties broken alphabetically for a stable order.
  const cloud = Array.from(tally.values()).sort(
    (a, b) => b.count - a.count || a.interest.localeCompare(b.interest)
  );

  res.json({ memberCount, mine, cloud });
});

export default router;
