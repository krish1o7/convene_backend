// ===== CONVENE BACKEND: seed-batch20.js =====
// Demo content for the Batch 20 domains (press room, wifi, membership, virtual
// hub, conference history, lost connections). Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import PressItem from './models/PressItem.js';
import WifiNetwork from './models/WifiNetwork.js';
import MembershipTier from './models/MembershipTier.js';
import MembershipJoin from './models/MembershipJoin.js';
import VirtualStream from './models/VirtualStream.js';
import ConferenceEdition from './models/ConferenceEdition.js';
import LostConnection from './models/LostConnection.js';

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

  // ---- Press Room ----
  await PressItem.deleteMany({ event: ev });
  await PressItem.create([
    { event: ev, kind: 'release', title: 'CHI 2026 opens with record attendance', body: 'The conference welcomes 3,500 researchers to Barcelona for a week of human-centered computing.', url: 'https://example.org/press/opening', contactEmail: '' },
    { event: ev, kind: 'release', title: 'Best Paper awards announced', body: 'This year’s honorees span accessibility, AI, and visualization.', url: 'https://example.org/press/awards', contactEmail: '' },
    { event: ev, kind: 'mediakit', title: 'Logos & brand assets', body: 'High-resolution logos, color palette, and usage guidelines.', url: 'https://example.org/mediakit.zip', contactEmail: '' },
    { event: ev, kind: 'mediakit', title: 'Speaker headshots', body: 'Approved photos of keynote speakers.', url: 'https://example.org/headshots.zip', contactEmail: '' },
    { event: ev, kind: 'contact', title: 'Press Office', body: 'For interviews and media access.', url: '', contactEmail: 'press@chi2026.example.org' }
  ]);

  // ---- WiFi ----
  await WifiNetwork.deleteMany({ event: ev });
  await WifiNetwork.create([
    { event: ev, area: 'Main halls', ssid: 'CHI2026', password: 'flourish2026', note: 'Use the 5GHz band for best speed.' },
    { event: ev, area: 'Press room', ssid: 'CHI2026-Press', password: 'mediakit26', note: 'Reserved for credentialed press.' },
    { event: ev, area: 'Campus-wide', ssid: 'eduroam', password: '', note: 'Use your home institution credentials.' }
  ]);

  // ---- Membership ----
  await MembershipTier.deleteMany({ event: ev });
  await MembershipJoin.deleteMany({ event: ev });
  await MembershipTier.create([
    { event: ev, name: 'Student', priceLabel: '$30 / yr', benefits: ['Digital library access', 'Member rate at events', 'Mentoring program'], order: 1 },
    { event: ev, name: 'Professional', priceLabel: '$120 / yr', benefits: ['Everything in Student', 'Voting rights', 'Special interest groups'], order: 2 },
    { event: ev, name: 'Lifetime', priceLabel: '$1,500', benefits: ['Everything in Professional', 'Recognition at events', 'No annual renewal'], order: 3 }
  ]);
  await MembershipJoin.create({ user: me._id, event: ev, tierName: 'Professional' });

  // ---- Virtual Hub (one live, others upcoming) ----
  await VirtualStream.deleteMany({ event: ev });
  await VirtualStream.create([
    { event: ev, sessionTitle: 'Opening Keynote: Designing for Human Flourishing', room: 'Hall A', startTime: hoursFromNow(-0.2), watchUrl: 'https://example.org/live/keynote', live: true },
    { event: ev, sessionTitle: 'Panel: The Future of Human-Centered AI', room: 'Hall A', startTime: hoursFromNow(3), watchUrl: 'https://example.org/live/panel', live: false },
    { event: ev, sessionTitle: 'Accessibility Showcase', room: 'Hall C', startTime: hoursFromNow(6), watchUrl: 'https://example.org/live/a11y', live: false }
  ]);

  // ---- Conference History ----
  await ConferenceEdition.deleteMany({ event: ev });
  await ConferenceEdition.create([
    { event: ev, year: 2025, city: 'Yokohama', theme: 'Connecting Worlds', attendees: 3300, highlight: 'First fully hybrid CHI with live captioning in every room.' },
    { event: ev, year: 2024, city: 'Honolulu', theme: 'Surfing the Wave of Change', attendees: 3100, highlight: 'Record number of accessibility papers.' },
    { event: ev, year: 2023, city: 'Hamburg', theme: 'Rediscovering Joy', attendees: 2900, highlight: 'Return to a full in-person program.' },
    { event: ev, year: 2022, city: 'New Orleans', theme: 'Bridging Communities', attendees: 2400, highlight: 'Largest virtual attendance to date.' }
  ]);

  // ---- Lost Connections ----
  await LostConnection.deleteMany({ event: ev });
  await LostConnection.create([
    { event: ev, poster: ada._id, whereMet: 'Coffee break, Tuesday', description: 'We talked about eval metrics for LLMs near the espresso bar. You had a green tote bag.', status: 'open' },
    { event: ev, poster: liang ? liang._id : me._id, whereMet: 'Poster session', description: 'You gave great feedback on my viz poster (board P-33) but I never got your name.', status: 'open' }
  ]);

  const counts = {
    press: await PressItem.countDocuments({ event: ev }),
    wifi: await WifiNetwork.countDocuments({ event: ev }),
    tiers: await MembershipTier.countDocuments({ event: ev }),
    streams: await VirtualStream.countDocuments({ event: ev }),
    editions: await ConferenceEdition.countDocuments({ event: ev }),
    lostConnections: await LostConnection.countDocuments({ event: ev })
  };
  console.log('Batch 20 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
