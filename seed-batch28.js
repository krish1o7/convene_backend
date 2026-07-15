// ===== CONVENE BACKEND: seed-batch28.js =====
// Demo content for the Batch 28 domains (expense splitter, hallway track,
// capture notes). Break Planner, Talk Picks, and Contacts Export are computed
// from existing data. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import SplitBill from './models/SplitBill.js';
import HallwayHangout from './models/HallwayHangout.js';
import CaptureNote from './models/CaptureNote.js';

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
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);

  // ---- Expense Splitter (the demo user as payer) ----
  await SplitBill.deleteMany({ event: ev });
  await SplitBill.create([
    { event: ev, payer: me._id, title: 'Dinner at Cal Pep', totalCents: 12000, participants: [
      { name: 'You', settled: true }, { name: 'Ada Okonkwo', settled: false }, { name: 'Liang Wei', settled: true }, { name: 'Priya Nair', settled: false }
    ] },
    { event: ev, payer: me._id, title: 'Airport taxi split', totalCents: 4000, participants: [
      { name: 'You', settled: true }, { name: 'Ada Okonkwo', settled: true }
    ] }
  ]);

  // ---- Hallway Track (active hangouts) ----
  await HallwayHangout.deleteMany({ event: ev });
  await HallwayHangout.create([
    { event: ev, host: ada ? ada._id : me._id, topic: 'LLM eval gripes (informal)', location: 'Atrium, near the big plant', note: 'Pull up a chair, no agenda.', active: true, joiners: ids([me, liang]) },
    { event: ev, host: me._id, topic: 'First-timers coffee huddle', location: 'Sponsor cafe', note: 'Say hi if it is your first CHI.', active: true, joiners: ids([ada]) }
  ]);

  // ---- Capture Notes (one pinned) ----
  await CaptureNote.deleteMany({ user: me._id, event: ev });
  await CaptureNote.create([
    { user: me._id, event: ev, text: 'Idea: a reciprocity nudge that shows mutual interests BEFORE the intro. Pitch to Ada.', pinned: true },
    { user: me._id, event: ev, text: 'Check appendix B of the keynote paper for the well-being scale.', pinned: false },
    { user: me._id, event: ev, text: 'Coffee at Nomad was the best near the venue. Go back tomorrow.', pinned: false }
  ]);

  const counts = {
    splitBills: await SplitBill.countDocuments({ event: ev }),
    hallwayHangouts: await HallwayHangout.countDocuments({ event: ev }),
    captureNotes: await CaptureNote.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 28 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
