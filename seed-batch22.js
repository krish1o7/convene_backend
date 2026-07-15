// ===== CONVENE BACKEND: seed-batch22.js =====
// Demo content for the Batch 22 domains (amenities, buddy system, live polls,
// vibe check, coat check). Local Phrases is computed. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import Amenity from './models/Amenity.js';
import BuddyOptIn from './models/BuddyOptIn.js';
import LivePoll from './models/LivePoll.js';
import SessionVibe from './models/SessionVibe.js';
import CoatCheckSlot from './models/CoatCheckSlot.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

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
  const cast = [me, ada, liang, priya].filter(Boolean);
  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });

  // ---- Amenities ----
  await Amenity.deleteMany({ event: ev });
  await Amenity.create([
    { event: ev, kind: 'restroom', name: 'Restrooms (accessible)', location: 'Near Hall A entrance', floor: 'Level 0', note: 'Step-free, gender-neutral options available.' },
    { event: ev, kind: 'water', name: 'Water refill station', location: 'Atrium', floor: 'Level 0', note: 'Bring your reusable bottle.' },
    { event: ev, kind: 'charging', name: 'Charging lounge', location: 'Mezzanine', floor: 'Level 1', note: 'Outlets and USB-C at every seat.' },
    { event: ev, kind: 'atm', name: 'ATM', location: 'Main lobby', floor: 'Level 0', note: 'Multi-currency.' },
    { event: ev, kind: 'prayer', name: 'Prayer & reflection room', location: 'Room 1.5', floor: 'Level 1', note: 'Quiet, available all event hours.' },
    { event: ev, kind: 'firstaid', name: 'First aid', location: 'Room 1.1', floor: 'Level 1', note: 'Staffed 08:00-18:00.' },
    { event: ev, kind: 'locker', name: 'Lockers', location: 'Near registration', floor: 'Level 0', note: 'Coin-free, app-controlled.' }
  ]);

  // ---- Buddy System (demo user paired with Ada) ----
  await BuddyOptIn.deleteMany({ event: ev });
  await BuddyOptIn.create([
    { user: me._id, event: ev, interests: ['llm', 'accessibility'], pairedWith: ada ? ada._id : null },
    ...(ada ? [{ user: ada._id, event: ev, interests: ['llm', 'research methods'], pairedWith: me._id }] : []),
    ...(liang ? [{ user: liang._id, event: ev, interests: ['visualization'], pairedWith: null }] : [])
  ]);

  // ---- Live Polls ----
  await LivePoll.deleteMany({ event: ev });
  const vote = (u, i) => ({ user: u._id, optionIndex: i });
  await LivePoll.create([
    { event: ev, author: me._id, question: 'What matters most for human-centered AI?', options: ['Transparency', 'Well-being', 'Performance', 'Privacy'], open: true,
      votes: [vote(me, 1), ...(ada ? [vote(ada, 1)] : []), ...(liang ? [vote(liang, 0)] : []), ...(priya ? [vote(priya, 3)] : [])] },
    { event: ev, author: me._id, question: 'Best format for a session?', options: ['Talk', 'Panel', 'Workshop', 'Poster'], open: true,
      votes: [vote(me, 2), ...(ada ? [vote(ada, 2)] : []), ...(liang ? [vote(liang, 1)] : [])] }
  ]);

  // ---- Vibe Check (on the first session) ----
  await SessionVibe.deleteMany({ event: ev });
  if (firstSession) {
    const vibes = ['inspired', 'engaged', 'inspired', 'ok'];
    let i = 0;
    for (const u of cast) {
      await SessionVibe.create({ event: ev, session: firstSession._id, user: u._id, vibe: vibes[i++ % vibes.length] });
    }
  }

  // ---- Coat Check (demo user reserved one) ----
  await CoatCheckSlot.deleteMany({ event: ev });
  await CoatCheckSlot.create([
    { event: ev, location: 'Hall A entrance', label: 'Main coat check', capacity: 200, reservedBy: [me._id] },
    { event: ev, location: 'Exhibition Hall', label: 'Bag & luggage storage', capacity: 50, reservedBy: [] }
  ]);

  const counts = {
    amenities: await Amenity.countDocuments({ event: ev }),
    buddyOptIns: await BuddyOptIn.countDocuments({ event: ev }),
    polls: await LivePoll.countDocuments({ event: ev }),
    vibes: await SessionVibe.countDocuments({ event: ev }),
    coatCheck: await CoatCheckSlot.countDocuments({ event: ev })
  };
  console.log('Batch 22 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
