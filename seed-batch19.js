// ===== CONVENE BACKEND: seed-batch19.js =====
// Demo content for the Batch 19 domains (reading list, day plan, session swap,
// speaker feedback, playlist, note templates). Day-plan suggestions are computed.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import ReadingListItem from './models/ReadingListItem.js';
import DayPlanSave from './models/DayPlanSave.js';
import SessionSwap from './models/SessionSwap.js';
import SpeakerFeedback from './models/SpeakerFeedback.js';
import PlaylistTrack from './models/PlaylistTrack.js';
import TemplatedNote from './models/TemplatedNote.js';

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
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);
  const sessions = await Session.find({ event: ev }).sort({ startTime: 1 });

  // ---- Reading List ----
  await ReadingListItem.deleteMany({ user: me._id, event: ev });
  await ReadingListItem.create([
    { user: me._id, event: ev, title: 'Designing for Human Flourishing in an AI World', authors: 'A. Researcher, B. Scholar', sessionRef: 'Opening Keynote', read: false },
    { user: me._id, event: ev, title: 'Participant-Driven Schedule Generation', authors: 'C. Planner', sessionRef: 'Systems track', read: false },
    { user: me._id, event: ev, title: 'Reciprocity Nudges in Networking', authors: 'E. Connector', sessionRef: 'CSCW', read: true }
  ]);

  // ---- Day Plan (a saved plan) ----
  await DayPlanSave.deleteMany({ user: me._id, event: ev });
  await DayPlanSave.create({ user: me._id, event: ev, sessionIds: sessions.slice(0, 4).map((s) => s._id) });

  // ---- Session Swap ----
  await SessionSwap.deleteMany({ event: ev });
  await SessionSwap.create([
    { event: ev, user: ada._id, kind: 'offer', sessionTitle: 'Hands-on LLM Evaluation Workshop', note: 'Got a spot but a conflict came up — happy to pass it on.', status: 'open' },
    { event: ev, user: liang._id, kind: 'request', sessionTitle: 'Accessible Prototyping Studio', note: 'Waitlisted — would love a seat if anyone is dropping.', status: 'open' },
    { event: ev, user: priya._id, kind: 'offer', sessionTitle: 'Designing Studies That Replicate', note: 'Switching to the poster session instead.', status: 'open' }
  ]);

  // ---- Speaker Feedback (the demo user's own private feedback) ----
  await SpeakerFeedback.deleteMany({ event: ev });
  await SpeakerFeedback.create([
    { event: ev, fromUser: me._id, speakerName: 'Prof. M. Alvarez', sessionTitle: 'Opening Keynote: Designing for Human Flourishing in an AI World', rating: 5, text: 'Brilliant framing. A clearer link to the eval metrics in the middle section would make it even stronger.', anonymous: false },
    { event: ev, fromUser: me._id, speakerName: 'Dr. K. Adeyemi', sessionTitle: 'Prompt Archaeology', rating: 4, text: 'Loved the examples; the live demo ran a touch long.', anonymous: true }
  ]);

  // ---- Collaborative Playlist ----
  await PlaylistTrack.deleteMany({ event: ev });
  await PlaylistTrack.create([
    { event: ev, addedBy: me._id, title: 'Lisztomania', artist: 'Phoenix', upvotes: ids([me, ada, liang]) },
    { event: ev, addedBy: ada._id, title: 'Midnight City', artist: 'M83', upvotes: ids([me, priya]) },
    { event: ev, addedBy: liang._id, title: 'Electric Feel', artist: 'MGMT', upvotes: ids([liang]) },
    { event: ev, addedBy: priya._id, title: 'On Hold', artist: 'The xx', upvotes: ids([me, ada]) }
  ]);

  // ---- Note Templates (a saved 'talk' note) ----
  await TemplatedNote.deleteMany({ user: me._id, event: ev });
  await TemplatedNote.create({
    user: me._id, event: ev, templateKey: 'talk', sessionRef: 'Opening Keynote',
    fields: {
      keyIdea: 'Optimize for well-being, not just engagement.',
      methods: 'Eight-week experience sampling; mixed-methods.',
      questions: 'How did they control for novelty effects?',
      followUps: 'Email the author for the well-being scale.'
    }
  });

  const counts = {
    readingList: await ReadingListItem.countDocuments({ user: me._id, event: ev }),
    dayPlanSaved: await DayPlanSave.countDocuments({ user: me._id, event: ev }),
    swaps: await SessionSwap.countDocuments({ event: ev }),
    speakerFeedback: await SpeakerFeedback.countDocuments({ event: ev }),
    playlist: await PlaylistTrack.countDocuments({ event: ev }),
    templatedNotes: await TemplatedNote.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 19 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
