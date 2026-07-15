// ===== CONVENE BACKEND: seed-batch8.js =====
// Demo content for the Batch 8 domains (live captions, citations, achievements,
// community channels). Sync status is computed and Integrations self-seed per
// user, so neither needs seeding here. Run AFTER seed-chi.js + seed-extras.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import TranscriptLine from './models/TranscriptLine.js';
import Citation from './models/Citation.js';
import Channel from './models/Channel.js';
import ChannelPost from './models/ChannelPost.js';
import EarnedBadge from './models/EarnedBadge.js';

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

  // ---- Live Captions: a running transcript on the earliest session ----
  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });
  await TranscriptLine.deleteMany({ event: ev });
  if (firstSession) {
    const base = new Date(firstSession.startTime || Date.now());
    const line = (mins, speaker, text) => ({
      session: firstSession._id, event: ev, speaker, text,
      ts: new Date(base.getTime() + mins * 60000)
    });
    await TranscriptLine.create([
      line(0, 'Chair', 'Good morning everyone, and welcome to the opening keynote.'),
      line(1, 'Keynote Speaker', 'Thank you. Today I want to talk about designing for human flourishing.'),
      line(2, 'Keynote Speaker', 'For decades our field optimized for engagement. I want to ask a harder question.'),
      line(4, 'Keynote Speaker', 'What would it mean to design technology that helps people thrive, not just click?'),
      line(6, 'Keynote Speaker', 'I will share three case studies and the metrics we used to evaluate well-being.'),
      line(8, 'Audience', 'Could you say more about how you measured well-being longitudinally?'),
      line(9, 'Keynote Speaker', 'Great question. We used experience sampling over an eight week period.')
    ]);
  }

  // ---- Citations: a few saved by the demo user ----
  await Citation.deleteMany({ user: me._id, event: ev });
  await Citation.create([
    { user: me._id, event: ev, title: 'Designing for Human Flourishing in an AI World', authors: 'A. Researcher, B. Scholar', year: '2026', venue: 'CHI 2026', key: 'flourishing26' },
    { user: me._id, event: ev, title: 'Participant-Driven Schedule Generation for Large Conferences', authors: 'C. Planner, D. Maker', year: '2026', venue: 'CHI 2026', key: 'schedule26' },
    { user: me._id, event: ev, title: 'Reciprocity Nudges Reduce Networking Non-Response', authors: 'E. Connector', year: '2025', venue: 'CSCW 2025', key: 'reciprocity25' }
  ]);

  // ---- Community Channels (global, year-round) + a couple of posts ----
  await Channel.deleteMany({});
  await ChannelPost.deleteMany({});
  const followers = (arr) => arr.filter(Boolean).map((u) => u._id);
  const channels = await Channel.create([
    { name: 'HCI Research', slug: 'hci-research', description: 'Year-round discussion of human-computer interaction research.', topic: 'research', followers: followers([me, ada, liang]) },
    { name: 'Accessibility', slug: 'accessibility', description: 'Inclusive design, assistive tech, and WCAG practice.', topic: 'accessibility', followers: followers([me, priya]) },
    { name: 'Academic Job Market', slug: 'job-market', description: 'Postings, advice, and timelines for academic and industry roles.', topic: 'careers', followers: followers([ada, priya]) },
    { name: 'PhD Life', slug: 'phd-life', description: 'Surviving and thriving through the doctorate.', topic: 'community', followers: followers([liang]) }
  ]);
  await ChannelPost.create([
    { channel: channels[0]._id, author: ada ? ada._id : me._id, body: 'What did everyone think of the opening keynote framing of well-being metrics?' },
    { channel: channels[0]._id, author: liang ? liang._id : me._id, body: 'The eight-week experience sampling design was clever. Curious about attrition.' },
    { channel: channels[1]._id, author: priya ? priya._id : me._id, body: 'Reminder: live captions are available in-app for every main-stage session.' }
  ]);

  // ---- Achievements: the demo user has earned two badges ----
  await EarnedBadge.deleteMany({ user: me._id, event: ev });
  await EarnedBadge.create([
    { user: me._id, event: ev, badgeKey: 'early_bird' },
    { user: me._id, event: ev, badgeKey: 'networker' }
  ]);

  const counts = {
    transcriptLines: await TranscriptLine.countDocuments({ event: ev }),
    citations: await Citation.countDocuments({ user: me._id, event: ev }),
    channels: await Channel.countDocuments({}),
    channelPosts: await ChannelPost.countDocuments({}),
    earnedBadges: await EarnedBadge.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 8 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
