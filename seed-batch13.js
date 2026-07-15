// ===== CONVENE BACKEND: seed-batch13.js =====
// Demo content for the Batch 13 domains (speaker following, emergency info,
// poster voting, follow-up reminders, paper discussions). Session comparison is
// computed from existing sessions, so it needs no seed.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import Poster from './models/Poster.js';
import SpeakerFollow from './models/SpeakerFollow.js';
import EmergencyContact from './models/EmergencyContact.js';
import PosterVote from './models/PosterVote.js';
import FollowUp from './models/FollowUp.js';
import PaperComment from './models/PaperComment.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';
const daysFromNow = (d) => new Date(Date.now() + d * 86400 * 1000);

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

  const sessions = await Session.find({ event: ev }).sort({ startTime: 1 });
  const firstSession = sessions[0];

  // ---- Speaker Following: follow a couple of the program's speakers ----
  await SpeakerFollow.deleteMany({ user: me._id, event: ev });
  const speakerNames = [...new Set(sessions.flatMap((s) => s.speakers || []))].filter(Boolean);
  for (const name of speakerNames.slice(0, 2)) {
    await SpeakerFollow.create({ user: me._id, event: ev, speakerName: name });
  }

  // ---- Emergency Info ----
  await EmergencyContact.deleteMany({ event: ev });
  await EmergencyContact.create([
    { event: ev, kind: 'medical', name: 'On-site Medical Team', detail: 'Paramedics on duty during event hours.', phone: '+1-555-0100', location: 'Hall A, near registration', hours: 'Daily 08:00–19:00' },
    { event: ev, kind: 'firstaid', name: 'First Aid Station', detail: 'Minor injuries and supplies.', phone: '', location: 'Level 0, Room 1.1', hours: 'Daily 08:00–18:00' },
    { event: ev, kind: 'security', name: 'Venue Security', detail: 'Lost access, incidents, after-hours.', phone: '+1-555-0142', location: 'Main entrance desk', hours: '24 hours' },
    { event: ev, kind: 'pharmacy', name: '24h Pharmacy', detail: 'Nearest all-night pharmacy.', phone: '+1-555-0188', location: '6 min walk, Carrer Gran 14', hours: '24 hours' },
    { event: ev, kind: 'accessibility', name: 'Accessibility Desk', detail: 'Mobility, sensory, and access support.', phone: '+1-555-0170', location: 'Registration, Hall A', hours: 'Daily 08:00–18:00' },
    { event: ev, kind: 'fire', name: 'Assembly Point', detail: 'Evacuation gathering point.', phone: '', location: 'North plaza, outside Hall A', hours: 'Always' }
  ]);

  // ---- Poster Voting: vote for posters (demo user + a couple others) ----
  const posters = await Poster.find({ event: ev }).limit(5);
  await PosterVote.deleteMany({ event: ev });
  if (posters.length) {
    await PosterVote.create({ event: ev, user: me._id, poster: posters[0]._id });
    if (ada) await PosterVote.create({ event: ev, user: ada._id, poster: posters[0]._id });
    if (liang && posters[1]) await PosterVote.create({ event: ev, user: liang._id, poster: posters[1]._id });
    if (priya && posters[2]) await PosterVote.create({ event: ev, user: priya._id, poster: posters[2]._id });
  }

  // ---- Follow-up Reminders (the demo user's) ----
  await FollowUp.deleteMany({ user: me._id, event: ev });
  await FollowUp.create([
    { user: me._id, event: ev, personName: 'Ada Okonkwo', note: 'Send the eval rubric we discussed at lunch.', dueDate: daysFromNow(2), done: false },
    { user: me._id, event: ev, personName: 'Liang Wei', note: 'Share the viz toolkit repo link.', dueDate: daysFromNow(5), done: false },
    { user: me._id, event: ev, personName: 'Poster #3 author', note: 'Ask about their dataset access.', dueDate: null, done: true }
  ]);

  // ---- Paper Discussions: a small thread on the opening session ----
  await PaperComment.deleteMany({ event: ev });
  if (firstSession) {
    const top1 = await PaperComment.create({ event: ev, session: firstSession._id, author: ada ? ada._id : me._id, anonymous: false, text: 'Strong framing. Did they release the well-being scale they used?', parent: null });
    await PaperComment.create({ event: ev, session: firstSession._id, author: liang ? liang._id : me._id, anonymous: false, text: 'I think it is in the supplementary material — appendix B.', parent: top1._id });
    await PaperComment.create({ event: ev, session: firstSession._id, author: me._id, anonymous: false, text: 'Thanks, found it. The eight-week sampling design is the interesting part.', parent: top1._id });
    await PaperComment.create({ event: ev, session: firstSession._id, author: priya ? priya._id : me._id, anonymous: true, text: 'Would love to see this replicated with an accessibility-focused cohort.', parent: null });
  }

  const counts = {
    speakerFollows: await SpeakerFollow.countDocuments({ user: me._id, event: ev }),
    emergency: await EmergencyContact.countDocuments({ event: ev }),
    posterVotes: await PosterVote.countDocuments({ event: ev }),
    followUps: await FollowUp.countDocuments({ user: me._id, event: ev }),
    paperComments: await PaperComment.countDocuments({ event: ev })
  };
  console.log('Batch 13 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
