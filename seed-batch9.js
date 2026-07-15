// ===== CONVENE BACKEND: seed-batch9.js =====
// Demo content for the Batch 9 domains (mentorship, birds-of-a-feather,
// conference goals, travel/carpool, session waitlist). Incident reports are
// deliberately NOT seeded — fabricating safety reports would be inappropriate;
// the reporting flow is exercised live. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import MentorProfile from './models/MentorProfile.js';
import BofSession from './models/BofSession.js';
import ConferenceGoal from './models/ConferenceGoal.js';
import TravelPost from './models/TravelPost.js';
import SessionCapacity from './models/SessionCapacity.js';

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
  const others = [ada, liang, priya].filter(Boolean);

  // ---- Mentorship: a few mentors offering time (demo user is a mentee) ----
  await MentorProfile.deleteMany({ event: ev });
  await MentorProfile.create([
    { user: ada._id, event: ev, role: 'mentor', topics: ['LLM evaluation', 'Research methods'], bio: 'Happy to talk through study design and evaluation for language-model work.', capacity: 3, menteeOf: [] },
    { user: liang._id, event: ev, role: 'mentor', topics: ['Data visualization', 'Academic writing'], bio: 'Eight years in viz research; can review figures and paper framing.', capacity: 2, menteeOf: [me._id] },
    { user: priya._id, event: ev, role: 'both', topics: ['Accessibility', 'Career growth'], bio: 'Mentoring on inclusive design and navigating industry research roles.', capacity: 4, menteeOf: [] }
  ]);

  // ---- Birds of a Feather: a couple proposed ad-hoc sessions ----
  const base = new Date(event.startDate || Date.now());
  const at = (dayOffset, hour) => { const d = new Date(base); d.setDate(d.getDate() + dayOffset); d.setHours(hour, 0, 0, 0); return d; };
  await BofSession.deleteMany({ event: ev });
  await BofSession.create([
    { event: ev, proposer: ada._id, title: 'LLM evaluation gripes & fixes', description: 'Informal swap of what is broken in current eval and what we can do about it.', room: 'Atrium table 4', time: at(0, 13), upvotes: [me._id, liang._id, priya._id], attendees: [me._id, liang._id] },
    { event: ev, proposer: priya._id, title: 'Accessibility in academic tooling', description: 'Make our own conference and lab tools accessible. Bring pain points.', room: 'Hall C foyer', time: at(1, 12), upvotes: [me._id, priya._id], attendees: [priya._id] },
    { event: ev, proposer: liang._id, title: 'Figures that actually communicate', description: 'Quick critique circle for your paper figures.', room: 'Poster atrium', time: at(1, 16), upvotes: [liang._id], attendees: [liang._id] }
  ]);

  // ---- Conference Goals (the demo user's checklist) ----
  await ConferenceGoal.deleteMany({ user: me._id, event: ev });
  await ConferenceGoal.create([
    { user: me._id, event: ev, text: 'Attend 5 sessions', kind: 'sessions', target: 5, progress: 2, done: false },
    { user: me._id, event: ev, text: 'Meet 3 new people', kind: 'people', target: 3, progress: 1, done: false },
    { user: me._id, event: ev, text: 'Visit every sponsor booth', kind: 'custom', target: 1, progress: 0, done: false },
    { user: me._id, event: ev, text: 'Submit feedback on the keynote', kind: 'custom', target: 1, progress: 1, done: true }
  ]);

  // ---- Travel & Carpool (offers and a request) ----
  await TravelPost.deleteMany({ event: ev });
  await TravelPost.create([
    { event: ev, author: ada._id, kind: 'offer', mode: 'car', origin: 'Downtown hotels', destination: 'Convention Center', time: at(0, 8), seats: 3, note: 'Leaving 8am sharp from the Marriott lobby.', joiners: [me._id] },
    { event: ev, author: me._id, kind: 'request', mode: 'taxi', origin: 'Airport (Terminal 1)', destination: 'Convention Center', time: at(-1, 18), seats: 1, note: 'Happy to split a taxi after the evening flight.', joiners: [] },
    { event: ev, author: liang._id, kind: 'offer', mode: 'transit', origin: 'University residences', destination: 'Convention Center', time: at(1, 8), seats: 5, note: 'Group metro trip — meet at the L9 platform.', joiners: [priya._id] }
  ]);

  // ---- Session Waitlist: capacity rows on three sessions (one full) ----
  await SessionCapacity.deleteMany({ event: ev });
  const sessions = await Session.find({ event: ev }).sort({ startTime: 1 }).limit(3);
  if (sessions.length >= 1) {
    // First session is FULL (capacity 2, two registered, demo user waitlisted).
    await SessionCapacity.create({ session: sessions[0]._id, event: ev, capacity: 2, registered: others.slice(0, 2).map((u) => u._id), waitlist: [me._id] });
  }
  if (sessions.length >= 2) {
    // Second has room; demo user already registered.
    await SessionCapacity.create({ session: sessions[1]._id, event: ev, capacity: 30, registered: [me._id, ...others.map((u) => u._id)], waitlist: [] });
  }
  if (sessions.length >= 3) {
    // Third open, demo user not yet in.
    await SessionCapacity.create({ session: sessions[2]._id, event: ev, capacity: 50, registered: others.map((u) => u._id), waitlist: [] });
  }

  const counts = {
    mentors: await MentorProfile.countDocuments({ event: ev }),
    bof: await BofSession.countDocuments({ event: ev }),
    goals: await ConferenceGoal.countDocuments({ user: me._id, event: ev }),
    travel: await TravelPost.countDocuments({ event: ev }),
    capacityRows: await SessionCapacity.countDocuments({ event: ev })
  };
  console.log('Batch 9 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
