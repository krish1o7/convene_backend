// ===== CONVENE BACKEND: seed-batch14.js =====
// Demo content for the Batch 14 domains (speed networking, bookmark collections,
// sustainability, accessibility requests, session check-in). Weather is computed.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import SpeedNetSession from './models/SpeedNetSession.js';
import SpeedNetSignup from './models/SpeedNetSignup.js';
import Collection from './models/Collection.js';
import TravelFootprint from './models/TravelFootprint.js';
import AccessRequest from './models/AccessRequest.js';
import SessionCheckin from './models/SessionCheckin.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000);

const run = async () => {
  await mongoose.connect(MONGO_URI);
  const event = await Event.findOne({ joinCode: 'CHI2026' });
  if (!event) { console.error('CHI event not found — run seed-chi.js first'); process.exit(1); }
  const ev = event._id;
  const me = await User.findOne({ email: 'chi@test.com' }) || await User.findOne();
  if (!me) { console.error('No demo user — run seed-chi.js first'); process.exit(1); }
  const ada = await User.findOne({ email: 'ada@chi.demo' });
  const liang = await User.findOne({ email: 'liang@chi.demo' });
  const priya = await User.findOne({ email: 'priya@chi.demo' });
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);
  const sessions = await Session.find({ event: ev }).sort({ startTime: 1 });

  // ---- Speed Networking: future sessions; demo user joined one ----
  await SpeedNetSession.deleteMany({ event: ev });
  await SpeedNetSignup.deleteMany({ event: ev });
  const sn = await SpeedNetSession.create([
    { event: ev, title: 'Speed Networking — Researchers', startTime: hoursFromNow(16), roundMinutes: 5, capacity: 20, participants: ids([me, ada, liang]) },
    { event: ev, title: 'Speed Networking — First-Timers', startTime: hoursFromNow(28), roundMinutes: 4, capacity: 16, participants: ids([priya]) }
  ]);
  await SpeedNetSignup.create({ user: me._id, event: ev, session: sn[0]._id });

  // ---- Bookmark Collections ----
  await Collection.deleteMany({ user: me._id, event: ev });
  await Collection.create([
    { user: me._id, event: ev, name: 'Must-see talks', color: 'primary', sessionIds: sessions.slice(0, 3).map((s) => s._id) },
    { user: me._id, event: ev, name: 'Accessibility track', color: 'accent', sessionIds: sessions.slice(3, 5).map((s) => s._id) }
  ]);

  // ---- Sustainability: the demo user's footprint + others pledged ----
  await TravelFootprint.deleteMany({ event: ev });
  // flight_long factor ~0.15 kg/km; 9000 km round trip -> ~1350 kg
  await TravelFootprint.create({ user: me._id, event: ev, mode: 'flight_long', distanceKm: 9000, estimateKg: 1350, offsetPledged: true });
  for (const u of [ada, liang]) {
    if (u) await TravelFootprint.create({ user: u._id, event: ev, mode: 'train', distanceKm: 600, estimateKg: 24, offsetPledged: true });
  }

  // ---- Accessibility Requests: the demo user's own request ----
  await AccessRequest.deleteMany({ user: me._id, event: ev });
  await AccessRequest.create({
    user: me._id, event: ev, session: sessions[0] ? sessions[0]._id : null,
    kind: 'captioning', note: 'Live captions for the opening keynote, please.', status: 'arranged'
  });

  // ---- Session Check-in: the demo user attended a couple sessions ----
  await SessionCheckin.deleteMany({ user: me._id, event: ev });
  for (const s of sessions.slice(0, 2)) {
    await SessionCheckin.create({ user: me._id, event: ev, session: s._id });
  }

  const counts = {
    speedNet: await SpeedNetSession.countDocuments({ event: ev }),
    collections: await Collection.countDocuments({ user: me._id, event: ev }),
    footprints: await TravelFootprint.countDocuments({ event: ev }),
    accessRequests: await AccessRequest.countDocuments({ user: me._id, event: ev }),
    checkins: await SessionCheckin.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 14 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
