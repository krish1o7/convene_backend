// ===== CONVENE BACKEND: seed-batch18.js =====
// Demo content for the Batch 18 domains (speaker green room, networking heatmap,
// poster print orders, session reminders). Translation and Currency are computed.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import SpeakerSlot from './models/SpeakerSlot.js';
import NetworkingZone from './models/NetworkingZone.js';
import PosterPrintOrder from './models/PosterPrintOrder.js';
import SessionReminder from './models/SessionReminder.js';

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
  const sessions = await Session.find({ event: ev }).sort({ startTime: 1 });

  // ---- Green Room: a speaking slot whose speakerName matches the demo user ----
  await SpeakerSlot.deleteMany({ event: ev });
  await SpeakerSlot.create([
    { event: ev, speakerName: me.name || 'Dr. Researcher', sessionTitle: 'Designing Evaluation That Survives Contact With Users', room: 'Hall C', startTime: hoursFromNow(18), durationMin: 20, slidesUploaded: false },
    { event: ev, speakerName: me.name || 'Dr. Researcher', sessionTitle: 'Panel: The Future of Human-Centered AI', room: 'Hall A', startTime: hoursFromNow(26), durationMin: 60, slidesUploaded: true }
  ]);

  // ---- Networking Heatmap zones ----
  await NetworkingZone.deleteMany({ event: ev });
  await NetworkingZone.create([
    { event: ev, name: 'Main Atrium Lounge', location: 'Level 0 atrium', capacityHint: 120 },
    { event: ev, name: 'Sponsor Hall Cafe', location: 'Exhibition Hall', capacityHint: 80 },
    { event: ev, name: 'Quiet Networking Nook', location: 'Level 1 mezzanine', capacityHint: 30 },
    { event: ev, name: 'Rooftop Terrace', location: 'Level 4', capacityHint: 100 },
    { event: ev, name: 'Poster Atrium', location: 'Poster hall', capacityHint: 150 }
  ]);

  // ---- Poster Print orders (across statuses) ----
  await PosterPrintOrder.deleteMany({ user: me._id, event: ev });
  await PosterPrintOrder.create([
    { user: me._id, event: ev, title: 'Participant-Driven Schedule Generation', size: 'A0', finish: 'matte', status: 'ready', note: 'Pickup at print desk.' },
    { user: me._id, event: ev, title: 'Reciprocity Nudges in Networking', size: 'A1', finish: 'glossy', status: 'printing', note: '' }
  ]);

  // ---- Session Reminders ----
  await SessionReminder.deleteMany({ user: me._id, event: ev });
  if (sessions.length >= 2) {
    await SessionReminder.create([
      { user: me._id, event: ev, session: sessions[0]._id, leadMinutes: 15, note: 'Sit near the front.' },
      { user: me._id, event: ev, session: sessions[1]._id, leadMinutes: 30, note: '' }
    ]);
  }

  const counts = {
    speakerSlots: await SpeakerSlot.countDocuments({ event: ev }),
    zones: await NetworkingZone.countDocuments({ event: ev }),
    posterOrders: await PosterPrintOrder.countDocuments({ user: me._id, event: ev }),
    reminders: await SessionReminder.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 18 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
