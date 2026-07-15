// ===== CONVENE BACKEND: seed-batch21.js =====
// Demo content for the Batch 21 domains (tip jar, sensory map, coffee chats,
// carbon offset, survival kit, quote wall). Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import SpeakerTip from './models/SpeakerTip.js';
import SensorySpace from './models/SensorySpace.js';
import CoffeeChatSlot from './models/CoffeeChatSlot.js';
import OffsetProject from './models/OffsetProject.js';
import OffsetPledge from './models/OffsetPledge.js';
import SurvivalKitProgress from './models/SurvivalKitProgress.js';
import SessionQuote from './models/SessionQuote.js';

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
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);

  // ---- Tip Jar (the demo user's sent tips) ----
  await SpeakerTip.deleteMany({ event: ev });
  await SpeakerTip.create([
    { event: ev, fromUser: me._id, speakerName: 'Prof. M. Alvarez', amountTokens: 5, message: 'That keynote was worth every minute. Thank you!' },
    { event: ev, fromUser: me._id, speakerName: 'Dr. K. Adeyemi', amountTokens: 3, message: 'Loved the prompt-archaeology framing.' }
  ]);

  // ---- Sensory Map ----
  await SensorySpace.deleteMany({ event: ev });
  await SensorySpace.create([
    { event: ev, name: 'Quiet Decompression Room', location: 'Level 1, Room 1.6', noiseLevel: 'low', lighting: 'dim', crowding: 'quiet', note: 'Soft seating, no talking. A place to reset.' },
    { event: ev, name: 'Main Atrium', location: 'Level 0', noiseLevel: 'high', lighting: 'bright', crowding: 'busy', note: 'Lively and loud — great for energy, tough for sensory overload.' },
    { event: ev, name: 'Library Corner', location: 'Level 2 mezzanine', noiseLevel: 'low', lighting: 'moderate', crowding: 'quiet', note: 'Calm, natural light, rarely crowded.' },
    { event: ev, name: 'Sponsor Hall', location: 'Exhibition Hall', noiseLevel: 'high', lighting: 'bright', crowding: 'busy', note: 'Bright screens and music. Bring ear protection if sensitive.' }
  ]);

  // ---- Coffee Chats (future; demo user hosts one, claimed another) ----
  await CoffeeChatSlot.deleteMany({ event: ev });
  await CoffeeChatSlot.create([
    { event: ev, host: me._id, topic: 'Breaking into HCI research', location: 'Atrium cafe', startTime: hoursFromNow(16), claimedBy: null },
    { event: ev, host: ada._id, topic: 'LLM evaluation war stories', location: 'Sponsor hall cafe', startTime: hoursFromNow(18), claimedBy: me._id },
    { event: ev, host: liang ? liang._id : me._id, topic: 'Designing better figures', location: 'Rooftop terrace', startTime: hoursFromNow(20), claimedBy: null }
  ]);

  // ---- Carbon Offset ----
  await OffsetProject.deleteMany({ event: ev });
  await OffsetPledge.deleteMany({ event: ev });
  const projects = await OffsetProject.create([
    { event: ev, name: 'Coastal Reforestation', kind: 'forestry', pricePerTonneLabel: '$18 / tonne', description: 'Restoring mangroves that sequester carbon and protect shorelines.' },
    { event: ev, name: 'Community Solar', kind: 'renewable', pricePerTonneLabel: '$22 / tonne', description: 'Funding rooftop solar for community centers.' },
    { event: ev, name: 'Clean Cookstoves', kind: 'community', pricePerTonneLabel: '$15 / tonne', description: 'Efficient stoves that cut fuel use and indoor smoke.' }
  ]);
  await OffsetPledge.create([
    { user: me._id, event: ev, project: projects[0]._id, tonnes: 2 },
    ...(ada ? [{ user: ada._id, event: ev, project: projects[1]._id, tonnes: 1 }] : []),
    ...(liang ? [{ user: liang._id, event: ev, project: projects[0]._id, tonnes: 3 }] : [])
  ]);

  // ---- Survival Kit (a few items checked) ----
  await SurvivalKitProgress.deleteMany({ user: me._id, event: ev });
  await SurvivalKitProgress.create({ user: me._id, event: ev, checkedItems: ['water-bottle', 'portable-charger', 'comfortable-shoes'] });

  // ---- Quote Wall ----
  await SessionQuote.deleteMany({ event: ev });
  await SessionQuote.create([
    { event: ev, author: ada._id, sessionTitle: 'Opening Keynote', speakerName: 'Prof. M. Alvarez', quote: 'We optimized for attention for a decade. It is time to optimize for attention well spent.', upvotes: ids([me, liang, priya]) },
    { event: ev, author: me._id, sessionTitle: 'Prompt Archaeology', speakerName: 'Dr. K. Adeyemi', quote: 'Every prompt is a tiny ethnography of how we think the model thinks.', upvotes: ids([ada, priya]) },
    { event: ev, author: liang ? liang._id : me._id, sessionTitle: 'Accessible Tooling', speakerName: 'Priya Nair', quote: 'Accessibility is not a feature you add. It is a question you ask from the first line of code.', upvotes: ids([me, ada]) }
  ]);

  const counts = {
    tips: await SpeakerTip.countDocuments({ event: ev }),
    sensory: await SensorySpace.countDocuments({ event: ev }),
    coffeeChats: await CoffeeChatSlot.countDocuments({ event: ev }),
    offsetProjects: await OffsetProject.countDocuments({ event: ev }),
    survivalKit: await SurvivalKitProgress.countDocuments({ user: me._id, event: ev }),
    quotes: await SessionQuote.countDocuments({ event: ev })
  };
  console.log('Batch 21 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
