// ===== CONVENE BACKEND: seed-batch26.js =====
// Demo content for the Batch 26 domains (session replay, exhibitor appointments,
// map pins, scan connections). Conflict Resolver and Recap Digest are computed.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import SessionReplay from './models/SessionReplay.js';
import SessionReplayProgress from './models/SessionReplayProgress.js';
import ExhibitorAppointment from './models/ExhibitorAppointment.js';
import MapPin from './models/MapPin.js';
import ScanConnection from './models/ScanConnection.js';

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

  // ---- Session Replay + progress ----
  await SessionReplay.deleteMany({ event: ev });
  await SessionReplayProgress.deleteMany({ event: ev });
  const replays = await SessionReplay.create([
    { event: ev, sessionTitle: 'Opening Keynote: Designing for Human Flourishing', speakerName: 'Prof. M. Alvarez', durationMin: 60, videoUrl: 'https://example.org/vod/keynote', thumbnailLabel: 'Keynote' },
    { event: ev, sessionTitle: 'Prompt Archaeology', speakerName: 'Dr. K. Adeyemi', durationMin: 25, videoUrl: 'https://example.org/vod/prompt', thumbnailLabel: 'Talk' },
    { event: ev, sessionTitle: 'Accessible Tooling Showcase', speakerName: 'Priya Nair', durationMin: 30, videoUrl: 'https://example.org/vod/a11y', thumbnailLabel: 'Showcase' }
  ]);
  await SessionReplayProgress.create([
    { user: me._id, event: ev, replay: replays[0]._id, percentWatched: 100 },
    { user: me._id, event: ev, replay: replays[1]._id, percentWatched: 40 }
  ]);

  // ---- Exhibitor Appointments ----
  await ExhibitorAppointment.deleteMany({ user: me._id, event: ev });
  await ExhibitorAppointment.create([
    { event: ev, user: me._id, sponsorName: 'Google Research', preferredTime: hoursFromNow(18), topic: 'On-device ML kit for an accessibility project', status: 'confirmed' },
    { event: ev, user: me._id, sponsorName: 'Adobe Research', preferredTime: hoursFromNow(22), topic: 'Generative editing API access for academics', status: 'requested' }
  ]);

  // ---- Map Pins ----
  await MapPin.deleteMany({ user: me._id, event: ev });
  await MapPin.create([
    { event: ev, user: me._id, label: 'My usual seat', area: 'Hall A, row 4', note: 'Good view, near the aisle.', kind: 'seat' },
    { event: ev, user: me._id, label: 'Best coffee', area: 'Atrium cafe', note: 'Flat whites are excellent.', kind: 'food' },
    { event: ev, user: me._id, label: 'Meet Sam (Google) here', area: 'Booth B-12', note: '6pm appointment.', kind: 'meeting' }
  ]);

  // ---- Scan Connections ----
  await ScanConnection.deleteMany({ event: ev });
  if (ada) await ScanConnection.create({ event: ev, fromUser: me._id, toUser: ada._id });
  if (liang) await ScanConnection.create({ event: ev, fromUser: me._id, toUser: liang._id });

  const counts = {
    replays: await SessionReplay.countDocuments({ event: ev }),
    appointments: await ExhibitorAppointment.countDocuments({ user: me._id, event: ev }),
    pins: await MapPin.countDocuments({ user: me._id, event: ev }),
    scanConnections: await ScanConnection.countDocuments({ event: ev })
  };
  console.log('Batch 26 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
