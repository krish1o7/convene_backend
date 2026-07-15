// ===== CONVENE BACKEND: routes/registration.js =====
// Registration, digital badge and on-site check-in. The badge is just the
// attendee's registration `code` rendered as a QR on the client; the only
// server truth is the Registration document and its status. Register is
// idempotent so an auto-register-on-appear never creates duplicates.
import express from 'express';
import Registration from '../models/Registration.js';
import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';
import { createNotification } from '../services/notify.js';

const router = express.Router();
router.use(authMiddleware);

// Generate a short, unambiguous badge code (no 0/O/1/I to keep it typable).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode(len = 6) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

// Allocate a code that isn't already taken (retries on the rare collision).
async function uniqueCode() {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = makeCode();
    const clash = await Registration.findOne({ code });
    if (!clash) return code;
  }
  // Fall back to a longer code if we somehow kept colliding.
  return makeCode(10);
}

// POST /register { event } — idempotent. Returns my registration with its code.
router.post('/register', async (req, res) => {
  const { event, ticketType } = req.body || {};
  if (!event) return res.status(400).json({ message: 'event is required' });

  let reg = await Registration.findOne({ user: req.user._id, event });
  if (reg) {
    // Re-register after a cancel just re-activates the existing badge.
    if (reg.status === 'cancelled') {
      reg.status = 'registered';
      await reg.save();
    }
    return res.json(reg);
  }

  const code = await uniqueCode();
  try {
    reg = await Registration.create({
      user: req.user._id,
      event,
      ticketType: ticketType || 'General',
      code
    });
  } catch (err) {
    // Lost a race on the unique (user,event) index — return the winner.
    if (err && err.code === 11000) {
      reg = await Registration.findOne({ user: req.user._id, event });
      if (reg) return res.json(reg);
    }
    throw err;
  }
  res.json(reg);
});

// GET /me?event= — my registration (code + status) for one event.
router.get('/me', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event query is required' });
  const reg = await Registration.findOne({ user: req.user._id, event });
  if (!reg) return res.status(404).json({ message: 'Not registered' });
  res.json(reg);
});

// POST /checkin { code } — organizer flips an attendee to checked_in by code.
// Returns the attendee's name + new status so the scanner shows a confirmation.
router.post('/checkin', async (req, res) => {
  const code = (req.body && req.body.code ? String(req.body.code) : '').trim().toUpperCase();
  if (!code) return res.status(400).json({ message: 'code is required' });

  const reg = await Registration.findOne({ code });
  if (!reg) return res.status(404).json({ message: 'No registration for that code' });
  if (reg.status === 'cancelled') {
    return res.status(409).json({ message: 'Registration is cancelled' });
  }

  const attendee = await User.findById(reg.user).select('name');
  const alreadyIn = reg.status === 'checked_in';

  if (!alreadyIn) {
    reg.status = 'checked_in';
    reg.checkedInAt = new Date();
    await reg.save();
    // Welcome the attendee in their notification center.
    await createNotification(reg.user, {
      eventId: reg.event,
      title: 'Checked in',
      body: 'You are checked in. Enjoy the event!',
      category: 'system',
      sourceType: 'registration',
      sourceId: String(reg._id)
    });
  }

  res.json({
    name: attendee ? attendee.name : 'Attendee',
    status: reg.status,
    alreadyCheckedIn: alreadyIn,
    checkedInAt: reg.checkedInAt
  });
});

// GET /stats?event= — registered vs checked_in counts for an organizer.
router.get('/stats', async (req, res) => {
  const { event } = req.query;
  if (!event) return res.status(400).json({ message: 'event query is required' });
  const [registered, checkedIn, cancelled] = await Promise.all([
    Registration.countDocuments({ event, status: { $in: ['registered', 'checked_in'] } }),
    Registration.countDocuments({ event, status: 'checked_in' }),
    Registration.countDocuments({ event, status: 'cancelled' })
  ]);
  res.json({
    registered,
    checkedIn,
    cancelled,
    notCheckedIn: Math.max(registered - checkedIn, 0)
  });
});

export default router;
