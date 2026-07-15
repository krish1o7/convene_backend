// ===== CONVENE BACKEND: seed-batch10.js =====
// Demo content for the Batch 10 domains (digital business card + shares,
// expenses, city guide, award voting, wellness rooms). Daily Briefing is
// computed from existing data, so it needs no seed. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import BusinessCard from './models/BusinessCard.js';
import CardShare from './models/CardShare.js';
import Expense from './models/Expense.js';
import CityPlace from './models/CityPlace.js';
import Award from './models/Award.js';
import AwardVote from './models/AwardVote.js';
import WellnessSlot from './models/WellnessSlot.js';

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

  // ---- Digital Business Card + a couple of shares ----
  await BusinessCard.deleteMany({ user: me._id, event: ev });
  const card = await BusinessCard.create({
    user: me._id, event: ev,
    displayName: me.name || 'Dr. Researcher',
    title: 'Research Scientist',
    org: 'Institute for Human-Centered Computing',
    email: me.email || 'researcher@example.edu',
    links: [
      { label: 'Website', url: 'https://example.edu/~researcher' },
      { label: 'Scholar', url: 'https://scholar.google.com/' }
    ],
    tagline: 'LLMs, accessibility, and visualization for human flourishing.',
    theme: 'indigo'
  });
  await CardShare.deleteMany({ fromCard: card._id });
  await CardShare.create([
    { fromCard: card._id, toUser: ada._id, event: ev },
    { fromCard: card._id, toUser: liang._id, event: ev }
  ]);

  // ---- Expenses ----
  await Expense.deleteMany({ user: me._id, event: ev });
  const day = (n) => { const d = new Date(event.startDate || Date.now()); d.setDate(d.getDate() + n); return d; };
  await Expense.create([
    { user: me._id, event: ev, category: 'travel', amount: 420.5, currency: 'USD', note: 'Round-trip flight', date: day(-1), reimbursable: true },
    { user: me._id, event: ev, category: 'lodging', amount: 189.0, currency: 'USD', note: 'Hotel, night 1', date: day(0), reimbursable: true },
    { user: me._id, event: ev, category: 'registration', amount: 650.0, currency: 'USD', note: 'CHI 2026 full registration', date: day(-3), reimbursable: true },
    { user: me._id, event: ev, category: 'meals', amount: 28.75, currency: 'USD', note: 'Dinner near venue', date: day(0), reimbursable: false }
  ]);

  // ---- City Guide ----
  await CityPlace.deleteMany({ event: ev });
  await CityPlace.create([
    { event: ev, name: 'La Pepita', category: 'food', description: 'Modern tapas, great for groups.', distance: '8 min walk', priceLevel: 2, url: 'https://maps.google.com/', savedBy: [me._id] },
    { event: ev, name: 'Nømad Coffee', category: 'coffee', description: 'Specialty espresso and pastries.', distance: '4 min walk', priceLevel: 1, url: 'https://maps.google.com/', savedBy: [me._id] },
    { event: ev, name: 'Sagrada Família', category: 'sights', description: 'Gaudí basilica — book tickets ahead.', distance: '15 min metro', priceLevel: 2, url: 'https://maps.google.com/' },
    { event: ev, name: 'Park Güell', category: 'sights', description: 'Hilltop park with mosaic terraces.', distance: '20 min metro', priceLevel: 1, url: 'https://maps.google.com/' },
    { event: ev, name: '24h Pharmacy', category: 'essentials', description: 'Open around the clock for essentials.', distance: '6 min walk', priceLevel: 0, url: 'https://maps.google.com/' },
    { event: ev, name: 'Convenience & SIM cards', category: 'essentials', description: 'Snacks, adapters, and local SIMs.', distance: '3 min walk', priceLevel: 0, url: 'https://maps.google.com/' },
    { event: ev, name: 'Jazz at Sant Jaume', category: 'nightlife', description: 'Live jazz most evenings.', distance: '12 min walk', priceLevel: 2, url: 'https://maps.google.com/' }
  ]);

  // ---- Award Voting ----
  await Award.deleteMany({ event: ev });
  await AwardVote.deleteMany({});
  const award = await Award.create({
    event: ev,
    name: "People's Choice: Best Talk",
    description: 'Vote for the talk that most inspired you. One vote each; you can change it while voting is open.',
    open: true,
    nominees: [
      { key: 'keynote', title: 'Designing for Human Flourishing in an AI World', subtitle: 'Opening Keynote' },
      { key: 'schedules', title: 'Participant-Driven Schedule Generation', subtitle: 'Systems track' },
      { key: 'reciprocity', title: 'Reciprocity Nudges in Networking', subtitle: 'Social computing' },
      { key: 'a11y', title: 'Accessible Tooling for Academic Work', subtitle: 'Accessibility track' }
    ]
  });
  await AwardVote.create([
    { award: award._id, user: me._id, nomineeKey: 'keynote' },
    { award: award._id, user: ada ? ada._id : me._id, nomineeKey: 'keynote' },
    { award: award._id, user: liang ? liang._id : me._id, nomineeKey: 'schedules' },
    { award: award._id, user: priya ? priya._id : me._id, nomineeKey: 'a11y' }
  ]);

  // ---- Wellness & Quiet Rooms ----
  // The wellness route only surfaces UPCOMING slots (startTime >= now), so these
  // are anchored to real future times rather than the program's (past) dates,
  // ensuring they appear during the demo regardless of when it is run.
  await WellnessSlot.deleteMany({ event: ev });
  const soon = (hoursFromNow, durationMin) => new Date(Date.now() + hoursFromNow * 3600 * 1000);
  await WellnessSlot.create([
    { event: ev, kind: 'quiet_room', title: 'Quiet Room (silent, no laptops)', room: 'Room 1.2', startTime: soon(2), durationMin: 120, capacity: 12, bookedBy: [me._id] },
    { event: ev, kind: 'meditation', title: 'Guided Meditation', room: 'Wellness Studio', startTime: soon(4), durationMin: 30, capacity: 2, bookedBy: cast.slice(1, 3).map((u) => u._id) },
    { event: ev, kind: 'yoga', title: 'Morning Yoga', room: 'Wellness Studio', startTime: soon(20), durationMin: 45, capacity: 20, bookedBy: [] },
    { event: ev, kind: 'nursing_room', title: 'Nursing / Parents Room', room: 'Room 1.4', startTime: soon(22), durationMin: 480, capacity: 4, bookedBy: [] }
  ]);

  const counts = {
    card: await BusinessCard.countDocuments({ user: me._id, event: ev }),
    cardShares: await CardShare.countDocuments({ fromCard: card._id }),
    expenses: await Expense.countDocuments({ user: me._id, event: ev }),
    cityPlaces: await CityPlace.countDocuments({ event: ev }),
    awards: await Award.countDocuments({ event: ev }),
    awardVotes: await AwardVote.countDocuments({ award: award._id }),
    wellnessSlots: await WellnessSlot.countDocuments({ event: ev })
  };
  console.log('Batch 10 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
