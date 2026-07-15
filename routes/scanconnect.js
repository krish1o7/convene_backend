// ===== CONVENE BACKEND: routes/scanconnect.js =====
// Scan Connect — a scan-to-connect flow distinct from the Business Card share log.
// Each user has a stable connectCode derived deterministically from their id (no
// randomness), so it can be shared as text or rendered as a QR block and always
// resolves back to the same person. GET returns the signed-in user's own code to
// share plus the list of people who've connected with them via scan (in either
// direction). POST looks up the user whose connectCode matches the supplied code
// and records a ScanConnection both ways. Both endpoints require EventMembership,
// and a scan rejects your own code (and self).
import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import ScanConnection from '../models/ScanConnection.js';
import EventMembership from '../models/EventMembership.js';
import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Crockford-ish base32 alphabet (no I/L/O/U) — unambiguous when typed or scanned.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// Derive a stable, human-typable connect code from a user id. Deterministic: the
// same id always yields the same code (no Math.random / Date.now), so a code can
// be shared once and reused. Hash the id, then map bytes onto the alphabet and
// group as XXXX-XXXX for legibility.
const connectCodeFor = (userId) => {
  const digest = crypto.createHash('sha256').update(String(userId)).digest();
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    raw += CODE_ALPHABET[digest[i] % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
};

// Normalize a code for comparison: uppercase, strip everything but alphabet chars.
const normalizeCode = (code) =>
  String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

// Shape a scan connection for the client, from the signed-in user's perspective.
// `direction` distinguishes a scan I performed ("out") from one performed on me
// ("in"); `person` is always the other party.
const scanConnectionView = (c, me) => {
  const fromId = String(c.fromUser && (c.fromUser._id || c.fromUser));
  const iScanned = fromId === me;
  const other = iScanned ? c.toUser : c.fromUser;
  return {
    id: String(c._id),
    direction: iScanned ? 'out' : 'in',
    personName: other && other.name ? other.name : 'Attendee',
    personHeadline: other && other.headline ? other.headline : '',
    personAffiliation: other && other.affiliation ? other.affiliation : '',
    ts: c.ts || c.createdAt
  };
};

// GET /?event=  — my own connect code to share, plus everyone I've exchanged
// contacts with via scan in this event (either direction), newest first.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: reads of scan connections require event membership.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use Scan Connect' });
  }

  const records = await ScanConnection.find({
    event,
    $or: [{ fromUser: req.user._id }, { toUser: req.user._id }]
  })
    .sort({ ts: -1 })
    .populate('fromUser', 'name headline affiliation')
    .populate('toUser', 'name headline affiliation');

  res.json({
    connectCode: connectCodeFor(me),
    connections: records.map((c) => scanConnectionView(c, me))
  });
});

// POST /  {code, event}  — scan/enter someone's connect code to exchange contacts.
// Resolves the code to a user, then records the connection in both directions.
// Requires event membership; rejects your own code and self.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { code, event } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const target = normalizeCode(code);
  if (!target) return res.status(400).json({ message: 'Connect code required' });

  // Authorization: only attendees of the event may exchange contacts in it.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to use Scan Connect' });
  }

  // Reject your own code up front (also caught by the self check below).
  if (target === normalizeCode(connectCodeFor(me))) {
    return res.status(400).json({ message: "That's your own code" });
  }

  // Resolve the code to a user. Codes are derived from ids, so we scan candidate
  // users and match deterministically (no reverse lookup table needed).
  const candidates = await User.find().select('_id name headline affiliation');
  const matched = candidates.find((u) => normalizeCode(connectCodeFor(u._id)) === target);
  if (!matched) {
    return res.status(404).json({ message: 'No attendee found for that code' });
  }
  if (String(matched._id) === me) {
    return res.status(400).json({ message: "That's your own code" });
  }

  const now = new Date();

  // Record both directions idempotently: upsert each (event, from, to) so
  // re-scanning the same code never duplicates the connection. The unique index
  // on (event, fromUser, toUser) backs this atomic guard.
  await ScanConnection.findOneAndUpdate(
    { event, fromUser: req.user._id, toUser: matched._id },
    { $setOnInsert: { event, fromUser: req.user._id, toUser: matched._id, ts: now } },
    { upsert: true, new: true }
  );
  await ScanConnection.findOneAndUpdate(
    { event, fromUser: matched._id, toUser: req.user._id },
    { $setOnInsert: { event, fromUser: matched._id, toUser: req.user._id, ts: now } },
    { upsert: true, new: true }
  );

  res.json(scanConnectionView({
    _id: matched._id,
    direction: 'out',
    fromUser: req.user._id,
    toUser: matched,
    ts: now
  }, me));
});

export default router;
