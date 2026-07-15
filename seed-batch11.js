// ===== CONVENE BACKEND: seed-batch11.js =====
// Demo content for the Batch 11 domains (ask-a-speaker, first-timer orientation,
// volunteer shifts, catering menus, shuttle transport, suggestion box).
// Time-based domains are anchored to real future times so their "upcoming"
// filters surface them during the demo. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import SpeakerQuestion from './models/SpeakerQuestion.js';
import NewcomerProgress from './models/NewcomerProgress.js';
import VolunteerShift from './models/VolunteerShift.js';
import CateringService from './models/CateringService.js';
import ShuttleRoute from './models/ShuttleRoute.js';
import Suggestion from './models/Suggestion.js';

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
  const cast = [me, ada, liang, priya].filter(Boolean);
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);

  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });

  // ---- Ask a Speaker: queued questions on the opening session ----
  await SpeakerQuestion.deleteMany({ event: ev });
  if (firstSession) {
    await SpeakerQuestion.create([
      { event: ev, session: firstSession._id, speakerName: firstSession.speakers?.[0] || 'Keynote Speaker', author: ada._id, anonymous: false, text: 'How did you measure well-being longitudinally without biasing behavior?', upvotes: ids([me, liang, priya]), answered: false },
      { event: ev, session: firstSession._id, speakerName: firstSession.speakers?.[0] || 'Keynote Speaker', author: liang._id, anonymous: true, text: 'What incentive structures would shift industry away from engagement metrics?', upvotes: ids([me, ada]), answered: false },
      { event: ev, session: firstSession._id, speakerName: firstSession.speakers?.[0] || 'Keynote Speaker', author: priya._id, anonymous: false, text: 'Were any of the case-study tools evaluated for accessibility?', upvotes: ids([me]), answered: true }
    ]);
  }

  // ---- First-Timer Orientation: the demo user's progress ----
  await NewcomerProgress.deleteMany({ user: me._id, event: ev });
  await NewcomerProgress.create({
    user: me._id, event: ev,
    completedSteps: ['profile', 'sessions'],
    wantsBuddy: true
  });
  // A few other newcomers also want a buddy (so the count is non-zero).
  for (const u of [ada, liang, priya]) {
    if (!u) continue;
    await NewcomerProgress.findOneAndUpdate(
      { user: u._id, event: ev },
      { $set: { wantsBuddy: true }, $setOnInsert: { completedSteps: [] } },
      { upsert: true }
    );
  }

  // ---- Volunteer Shifts (future-anchored; one full) ----
  await VolunteerShift.deleteMany({ event: ev });
  await VolunteerShift.create([
    { event: ev, title: 'Registration desk — morning', role: 'Greeter', location: 'Hall A entrance', startTime: hoursFromNow(15), durationMin: 120, capacity: 4, signedUp: ids([me]) },
    { event: ev, title: 'Session room AV support', role: 'AV runner', location: 'Hall C', startTime: hoursFromNow(18), durationMin: 90, capacity: 2, signedUp: ids([ada, liang]) },
    { event: ev, title: 'Poster session setup', role: 'Setup crew', location: 'Atrium', startTime: hoursFromNow(40), durationMin: 60, capacity: 6, signedUp: [] }
  ]);

  // ---- Catering & Menus (future-anchored) ----
  await CateringService.deleteMany({ event: ev });
  await CateringService.create([
    { event: ev, title: 'Welcome Coffee', mealType: 'coffee', location: 'Atrium', startTime: hoursFromNow(14), endTime: hoursFromNow(15),
      menuItems: [ { name: 'Drip & espresso', tags: ['VG'] }, { name: 'Assorted pastries', tags: ['V', 'Nuts'] }, { name: 'Fresh fruit', tags: ['VG', 'GF'] } ] },
    { event: ev, title: 'Lunch — Day 1', mealType: 'lunch', location: 'Exhibition Hall', startTime: hoursFromNow(18), endTime: hoursFromNow(20),
      menuItems: [ { name: 'Grilled vegetable wraps', tags: ['V'] }, { name: 'Chickpea salad', tags: ['VG', 'GF'] }, { name: 'Roast chicken', tags: ['GF'] }, { name: 'Brownies', tags: ['V', 'Nuts'] } ] },
    { event: ev, title: 'Evening Reception', mealType: 'reception', location: 'Rooftop Terrace', startTime: hoursFromNow(28), endTime: hoursFromNow(30),
      menuItems: [ { name: 'Tapas selection', tags: ['V'] }, { name: 'Local cheeses', tags: ['V', 'GF'] }, { name: 'Sparkling & soft drinks', tags: ['VG'] } ] }
  ]);

  // ---- Shuttle & Transport (future departures) ----
  await ShuttleRoute.deleteMany({ event: ev });
  const depSpread = (startH) => [0, 0.5, 1, 1.5, 2].map((d) => hoursFromNow(startH + d));
  await ShuttleRoute.create([
    { event: ev, name: 'Hotel Loop', from: 'Downtown hotels', to: 'Convention Center', stops: ['Marriott', 'Hilton', 'Plaza Hotel'], departures: depSpread(1), note: 'Runs every 30 minutes during peak hours.' },
    { event: ev, name: 'Airport Express', from: 'Convention Center', to: 'Airport (T1 & T2)', stops: ['Terminal 1', 'Terminal 2'], departures: depSpread(3), note: 'Allow 40 minutes for travel time.' }
  ]);

  // ---- Suggestion Box ----
  await Suggestion.deleteMany({ event: ev });
  await Suggestion.create([
    { event: ev, author: ada._id, anonymous: false, text: 'Please add more vegetarian options at lunch.', category: 'food', upvotes: ids([me, liang, priya]), status: 'planned' },
    { event: ev, author: liang._id, anonymous: true, text: 'Power outlets in the session rooms are scarce.', category: 'venue', upvotes: ids([me, ada]), status: 'open' },
    { event: ev, author: me._id, anonymous: false, text: 'A dark mode for the app would be easier on the eyes in sessions.', category: 'app', upvotes: ids([priya]), status: 'done' },
    { event: ev, author: priya._id, anonymous: false, text: 'Could the poster session be longer? It felt rushed.', category: 'program', upvotes: ids([me, ada, liang]), status: 'open' }
  ]);

  const counts = {
    questions: await SpeakerQuestion.countDocuments({ event: ev }),
    orientation: await NewcomerProgress.countDocuments({ event: ev }),
    volunteer: await VolunteerShift.countDocuments({ event: ev }),
    catering: await CateringService.countDocuments({ event: ev }),
    shuttle: await ShuttleRoute.countDocuments({ event: ev }),
    suggestions: await Suggestion.countDocuments({ event: ev })
  };
  console.log('Batch 11 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
