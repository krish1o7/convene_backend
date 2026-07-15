// ===== CONVENE BACKEND: seed-batch12.js =====
// Demo content for the Batch 12 domains (exhibitor passport, session materials,
// live word cloud, pronouns/pronunciation, raffle, lunch roulette).
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import Sponsor from './models/Sponsor.js';
import PassportStamp from './models/PassportStamp.js';
import SessionMaterial from './models/SessionMaterial.js';
import WordCloudEntry from './models/WordCloudEntry.js';
import IdentityPrefs from './models/IdentityPrefs.js';
import Raffle from './models/Raffle.js';
import LunchGroup from './models/LunchGroup.js';
import LunchSignup from './models/LunchSignup.js';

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
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);

  // ---- Exhibitor Passport: collect stamps for some of the event's sponsors ----
  const sponsors = await Sponsor.find({ event: ev });
  await PassportStamp.deleteMany({ user: me._id, event: ev });
  if (sponsors.length) {
    const collected = sponsors.slice(0, Math.max(1, Math.floor(sponsors.length / 2)));
    for (const s of collected) {
      await PassportStamp.create({ user: me._id, event: ev, sponsor: s._id });
    }
  }

  // ---- Session Materials on the opening session ----
  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });
  await SessionMaterial.deleteMany({ event: ev });
  if (firstSession) {
    await SessionMaterial.create([
      { event: ev, session: firstSession._id, kind: 'slides', title: 'Keynote slides (PDF)', url: 'https://example.org/keynote.pdf', addedBy: me._id },
      { event: ev, session: firstSession._id, kind: 'handout', title: 'Well-being metrics handout', url: 'https://example.org/handout.pdf', addedBy: me._id },
      { event: ev, session: firstSession._id, kind: 'code', title: 'Analysis notebooks (GitHub)', url: 'https://github.com/example/wellbeing', addedBy: me._id },
      { event: ev, session: firstSession._id, kind: 'video', title: 'Recording (available after)', url: 'https://example.org/keynote.mp4', addedBy: me._id }
    ]);
  }

  // ---- Live Word Cloud on the opening session ----
  await WordCloudEntry.deleteMany({ event: ev });
  if (firstSession) {
    const words = [
      [me, 'flourishing'], [ada, 'wellbeing'], [liang, 'metrics'], [priya, 'accessibility'],
    ];
    for (const [u, w] of words) {
      if (u) await WordCloudEntry.create({ event: ev, session: firstSession._id, user: u._id, word: w });
    }
    // a few duplicate words to make the cloud weighting visible
    if (ada) await WordCloudEntry.deleteOne({ event: ev, session: firstSession._id, user: ada._id });
    if (ada) await WordCloudEntry.create({ event: ev, session: firstSession._id, user: ada._id, word: 'flourishing' });
  }

  // ---- Identity (pronouns / pronunciation): demo user + a couple sharing publicly ----
  await IdentityPrefs.deleteMany({ event: ev });
  await IdentityPrefs.create([
    { user: me._id, event: ev, pronouns: 'she/her', phoneticName: 'doctor REH-sur-cher', pronunciationNote: 'The "ea" is a soft e.', sharePublicly: true },
    ...(ada ? [{ user: ada._id, event: ev, pronouns: 'she/her', phoneticName: 'AH-dah oh-KON-kwoh', pronunciationNote: 'Stress the first syllable of each name.', sharePublicly: true }] : []),
    ...(liang ? [{ user: liang._id, event: ev, pronouns: 'he/him', phoneticName: 'lee-AHNG way', pronunciationNote: '', sharePublicly: true }] : []),
    ...(priya ? [{ user: priya._id, event: ev, pronouns: 'they/them', phoneticName: 'PREE-yah NYE-er', pronunciationNote: '', sharePublicly: false }] : [])
  ]);

  // ---- Raffles: one open (with entries), one already drawn (winner) ----
  await Raffle.deleteMany({ event: ev });
  await Raffle.create([
    { event: ev, title: 'Daily Prize Draw', prize: 'Noise-cancelling headphones', sponsor: sponsors[0]?.companyName || 'ACM', open: true, entries: ids([me, ada, liang]), winner: null, drawnAt: null },
    { event: ev, title: 'Opening-day Raffle', prize: 'Conference dinner for two', sponsor: sponsors[0]?.companyName || 'ACM', open: false, entries: ids([ada, liang, priya]), winner: liang ? liang._id : (ada ? ada._id : me._id), drawnAt: new Date() }
  ]);

  // ---- Lunch Roulette: a group with members + the demo user's signup ----
  await LunchGroup.deleteMany({ event: ev });
  await LunchSignup.deleteMany({ event: ev });
  const group = await LunchGroup.create({
    event: ev, mealLabel: 'Lunch — Day 1', topic: 'LLMs & evaluation', members: ids([me, ada, liang]), capacity: 6, table: 'Table 7'
  });
  await LunchSignup.create([
    { user: me._id, event: ev, optedIn: true, assignedGroup: group._id },
    ...(ada ? [{ user: ada._id, event: ev, optedIn: true, assignedGroup: group._id }] : []),
    ...(liang ? [{ user: liang._id, event: ev, optedIn: true, assignedGroup: group._id }] : [])
  ]);

  const counts = {
    stamps: await PassportStamp.countDocuments({ user: me._id, event: ev }),
    sponsors: sponsors.length,
    materials: await SessionMaterial.countDocuments({ event: ev }),
    wordcloud: await WordCloudEntry.countDocuments({ event: ev }),
    identity: await IdentityPrefs.countDocuments({ event: ev }),
    raffles: await Raffle.countDocuments({ event: ev }),
    lunchGroups: await LunchGroup.countDocuments({ event: ev })
  };
  console.log('Batch 12 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
