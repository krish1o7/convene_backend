// ===== CONVENE BACKEND: seed-batch27.js =====
// Demo content for the Batch 27 domains (job fair, access profile, live
// attendance, daily challenge, speaker spotlight, connection notes).
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import JobFairBooth from './models/JobFairBooth.js';
import AccessProfile from './models/AccessProfile.js';
import LiveAttendance from './models/LiveAttendance.js';
import DailyChallengeDone from './models/DailyChallengeDone.js';
import SpotlightSpeaker from './models/SpotlightSpeaker.js';
import ConnectionNote from './models/ConnectionNote.js';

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
  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });

  // ---- Job Fair ----
  await JobFairBooth.deleteMany({ event: ev });
  await JobFairBooth.create([
    { event: ev, company: 'Google Research', roles: ['Research Scientist', 'PhD Intern'], startTime: hoursFromNow(16), location: 'Career Hall, B-2', capacity: 40, rsvps: ids([me, ada]) },
    { event: ev, company: 'Adobe Research', roles: ['Research Intern', 'Design Researcher'], startTime: hoursFromNow(18), location: 'Career Hall, B-5', capacity: 30, rsvps: ids([liang]) },
    { event: ev, company: 'A Startup', roles: ['Founding Designer'], startTime: hoursFromNow(40), location: 'Startup Alley', capacity: 15, rsvps: [] }
  ]);

  // ---- Access Profile ----
  await AccessProfile.deleteMany({ user: me._id, event: ev });
  await AccessProfile.create({ user: me._id, event: ev, mobility: false, vision: false, hearing: true, cognitive: false, preferredSeating: 'front', notes: 'Front/aisle seating for lip-reading; please enable live captions in main-stage rooms.', sharePublicly: true });

  // ---- Live Attendance (on the first session) ----
  await LiveAttendance.deleteMany({ event: ev });
  if (firstSession) {
    for (const u of [me, ada, liang, priya].filter(Boolean)) {
      await LiveAttendance.create({ event: ev, session: firstSession._id, user: u._id });
    }
  }

  // ---- Daily Challenge (demo user done today) ----
  await DailyChallengeDone.deleteMany({ event: ev });
  await DailyChallengeDone.create([
    { user: me._id, event: ev, day: today() },
    ...(ada ? [{ user: ada._id, event: ev, day: today() }] : []),
    ...(liang ? [{ user: liang._id, event: ev, day: today() }] : [])
  ]);

  // ---- Speaker Spotlight (today + upcoming) ----
  await SpotlightSpeaker.deleteMany({ event: ev });
  await SpotlightSpeaker.create([
    { event: ev, name: 'Dr. Maya Alvarez', affiliation: 'Institute for Human-Centered Computing', talkTitle: 'Designing for Human Flourishing', bio: 'Maya leads research on well-being metrics for interactive AI systems and has shaped the field for a decade.', funFact: 'Once ran a study entirely on paper to avoid biasing participants with screens.', day: today(), order: 1 },
    { event: ev, name: 'Kojo Adeyemi', affiliation: 'University of Lagos', talkTitle: 'Prompt Archaeology', bio: 'Kojo studies how people reason about language models through the prompts they write.', funFact: 'Collects vintage keyboards.', day: 'any', order: 2 }
  ]);

  // ---- Connection Notes ----
  await ConnectionNote.deleteMany({ user: me._id, event: ev });
  await ConnectionNote.create([
    { user: me._id, event: ev, personName: 'Ada Okonkwo', company: 'CHI University', note: 'Sharp on LLM eval. Said she would send the rubric. Follow up Friday.', tags: ['llm', 'follow-up'] },
    { user: me._id, event: ev, personName: 'Liang Wei', company: 'Viz Lab', note: 'Great viz toolkit. Wants to co-author a workshop next year.', tags: ['visualization', 'collab'] }
  ]);

  const counts = {
    jobFair: await JobFairBooth.countDocuments({ event: ev }),
    accessProfile: await AccessProfile.countDocuments({ user: me._id, event: ev }),
    liveAttendance: await LiveAttendance.countDocuments({ event: ev }),
    challengeDone: await DailyChallengeDone.countDocuments({ event: ev }),
    spotlight: await SpotlightSpeaker.countDocuments({ event: ev }),
    connectionNotes: await ConnectionNote.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 27 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
