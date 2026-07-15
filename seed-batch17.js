// ===== CONVENE BACKEND: seed-batch17.js =====
// Demo content for the Batch 17 domains (sponsor demos, lightning talks, time
// capsule, application tracker, editors' picks, gratitude wall).
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import SponsorDemo from './models/SponsorDemo.js';
import LightningTalk from './models/LightningTalk.js';
import TimeCapsuleNote from './models/TimeCapsuleNote.js';
import JobApplication from './models/JobApplication.js';
import EditorsPick from './models/EditorsPick.js';
import GratitudeNote from './models/GratitudeNote.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000);
const today = () => new Date().toISOString().slice(0, 10);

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

  // ---- Sponsor Demos (future) ----
  await SponsorDemo.deleteMany({ event: ev });
  await SponsorDemo.create([
    { event: ev, sponsorName: 'Adobe Research', product: 'Generative editing toolkit', description: 'Hands-on demo of the new creative tooling.', startTime: hoursFromNow(16), durationMin: 30, capacity: 12, bookedBy: ids([me, ada]) },
    { event: ev, sponsorName: 'Google Research', product: 'On-device ML kit', description: 'Build privacy-preserving features that run locally.', startTime: hoursFromNow(20), durationMin: 30, capacity: 10, bookedBy: ids([liang]) },
    { event: ev, sponsorName: 'Microsoft Research', product: 'Accessibility SDK', description: 'Add captions and screen-reader support fast.', startTime: hoursFromNow(42), durationMin: 45, capacity: 8, bookedBy: [] }
  ]);

  // ---- Lightning Talks ----
  await LightningTalk.deleteMany({ event: ev });
  await LightningTalk.create([
    { event: ev, proposer: ada._id, title: 'Five things I got wrong about user studies', abstract: 'Quick, honest lessons from the field.', upvotes: ids([me, liang, priya]), slotAssigned: true, order: 1 },
    { event: ev, proposer: liang._id, title: 'A tiny tool for better figures', abstract: 'A 5-minute live demo.', upvotes: ids([me, ada]), slotAssigned: false, order: 2 },
    { event: ev, proposer: me._id, title: 'How we cut our eval time in half', abstract: 'One workflow change, big payoff.', upvotes: ids([priya]), slotAssigned: false, order: 3 }
  ]);

  // ---- Time Capsule (one locked future note, one already unlocked) ----
  await TimeCapsuleNote.deleteMany({ user: me._id, event: ev });
  await TimeCapsuleNote.create([
    { user: me._id, event: ev, text: 'Did you follow up with the three people you met at the keynote? Be brave and email them.', deliverAfter: hoursFromNow(24 * 30), delivered: false },
    { user: me._id, event: ev, text: 'Note to past me: the hallway track really was the best part. Go to more of it next time.', deliverAfter: hoursFromNow(-24), delivered: true }
  ]);

  // ---- Application Tracker (across stages) ----
  await JobApplication.deleteMany({ user: me._id, event: ev });
  await JobApplication.create([
    { user: me._id, event: ev, company: 'Adobe Research', role: 'Research Scientist Intern', stage: 'interviewing', note: 'Onsite scheduled for next week.', link: 'https://example.org/adobe' },
    { user: me._id, event: ev, company: 'Google Research', role: 'PhD Researcher', stage: 'applied', note: 'Submitted via the booth.', link: '' },
    { user: me._id, event: ev, company: 'A Startup', role: 'Founding Designer', stage: 'interested', note: 'Met them at the social.', link: '' },
    { user: me._id, event: ev, company: 'BigCo', role: 'UX Researcher', stage: 'offer', note: 'Verbal offer — negotiating.', link: '' }
  ]);

  // ---- Editors' Picks ----
  await EditorsPick.deleteMany({ event: ev });
  await EditorsPick.create([
    { event: ev, title: 'Do not miss: the opening keynote', blurb: 'Sets the tone for the whole conference.', kind: 'session', refLabel: 'Hall A, 08:00', day: today(), savedBy: ids([me]) },
    { event: ev, title: 'Sponsor demo worth your time', blurb: 'The on-device ML kit is genuinely useful.', kind: 'sponsor', refLabel: 'Google Research booth', day: 'any', savedBy: [] },
    { event: ev, title: 'Rooftop social tonight', blurb: 'Best networking of the event, hands down.', kind: 'social', refLabel: 'Terrace, 19:30', day: today(), savedBy: ids([me, ada]) },
    { event: ev, title: 'Pace yourself', blurb: 'Pick three priorities a day and let the rest go.', kind: 'tip', refLabel: '', day: 'any', savedBy: [] }
  ]);

  // ---- Gratitude Wall ----
  await GratitudeNote.deleteMany({ event: ev });
  await GratitudeNote.create([
    { event: ev, author: me._id, anonymous: false, toName: 'The volunteer team', text: 'Registration was so smooth this year. Thank you!', hearts: ids([ada, liang]) },
    { event: ev, author: ada._id, anonymous: false, toName: 'Prof. Alvarez', text: 'Your keynote gave me a whole new research direction.', hearts: ids([me, priya]) },
    { event: ev, author: liang._id, anonymous: true, toName: 'Whoever returned my badge', text: 'You saved my afternoon. Much appreciated.', hearts: ids([me]) }
  ]);

  const counts = {
    sponsorDemos: await SponsorDemo.countDocuments({ event: ev }),
    lightning: await LightningTalk.countDocuments({ event: ev }),
    timeCapsule: await TimeCapsuleNote.countDocuments({ user: me._id, event: ev }),
    applications: await JobApplication.countDocuments({ user: me._id, event: ev }),
    editorsPicks: await EditorsPick.countDocuments({ event: ev }),
    gratitude: await GratitudeNote.countDocuments({ event: ev })
  };
  console.log('Batch 17 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
