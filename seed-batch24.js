// ===== CONVENE BACKEND: seed-batch24.js =====
// Demo content for the Batch 24 domains (booth map, awards gallery, quick links).
// Slides Archive, Interests Cloud, and Event Stats are computed from existing
// collections. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import BoothMapEntry from './models/BoothMapEntry.js';
import AwardWinner from './models/AwardWinner.js';
import QuickLink from './models/QuickLink.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

const run = async () => {
  await mongoose.connect(MONGO_URI);
  const event = await Event.findOne({ joinCode: 'CHI2026' });
  if (!event) { console.error('CHI event not found — run seed-chi.js first'); process.exit(1); }
  const ev = event._id;
  const me = await User.findOne({ email: 'chi@test.com' }) || await User.findOne();
  if (!me) { console.error('No demo user — run seed-chi.js first'); process.exit(1); }

  // ---- Booth Map ----
  await BoothMapEntry.deleteMany({ event: ev });
  await BoothMapEntry.create([
    { event: ev, sponsor: 'ACM Digital Library', boothNumber: 'A-01', zone: 'Platinum', hall: 'Exhibition Hall', description: 'Browse the full digital library and meet the editors.', savedBy: [me._id] },
    { event: ev, sponsor: 'Adobe Research', boothNumber: 'A-04', zone: 'Platinum', hall: 'Exhibition Hall', description: 'Live demos of generative editing tools.', savedBy: [] },
    { event: ev, sponsor: 'Google Research', boothNumber: 'B-12', zone: 'Gold', hall: 'Exhibition Hall', description: 'On-device ML kit and hiring info.', savedBy: [me._id] },
    { event: ev, sponsor: 'Microsoft Research', boothNumber: 'B-15', zone: 'Gold', hall: 'Exhibition Hall', description: 'Accessibility SDK hands-on.', savedBy: [] },
    { event: ev, sponsor: 'Startup Alley', boothNumber: 'C-30', zone: 'Startup', hall: 'Atrium', description: 'Early-stage HCI startups demoing.', savedBy: [] }
  ]);

  // ---- Awards Gallery ----
  await AwardWinner.deleteMany({ event: ev });
  await AwardWinner.create([
    { event: ev, category: 'Best Paper', winnerName: 'A. Researcher & B. Scholar', work: 'Designing for Human Flourishing in an AI World', year: 2026, blurb: 'For a bold reframing of well-being as a first-class design goal.' },
    { event: ev, category: 'Best Paper Honorable Mention', winnerName: 'C. Planner', work: 'Participant-Driven Schedule Generation', year: 2026, blurb: 'For a practical, deployable approach to conference scheduling.' },
    { event: ev, category: 'Lasting Impact', winnerName: 'Dr. M. Alvarez', work: 'A decade of human-centered AI research', year: 2026, blurb: 'For sustained contributions shaping the field.' },
    { event: ev, category: 'Best Paper', winnerName: 'Prior Winner', work: 'Reciprocity Nudges in Networking', year: 2025, blurb: 'Last year’s honoree.' }
  ]);

  // ---- Quick Links ----
  await QuickLink.deleteMany({ event: ev });
  await QuickLink.create([
    { event: ev, title: 'Venue floor map', subtitle: 'Find any hall, room, or booth', kind: 'map', url: 'https://example.org/map', order: 1 },
    { event: ev, title: 'Full program (PDF)', subtitle: 'Download the printable schedule', kind: 'schedule', url: 'https://example.org/program.pdf', order: 2 },
    { event: ev, title: 'WiFi & connectivity', subtitle: 'Network names and passwords', kind: 'wifi', url: '', order: 3 },
    { event: ev, title: 'Code of conduct', subtitle: 'Our shared commitments', kind: 'conduct', url: 'https://example.org/conduct', order: 4 },
    { event: ev, title: 'Help & support', subtitle: 'Ask the organizers anything', kind: 'help', url: '', order: 5 },
    { event: ev, title: 'Follow #CHI2026', subtitle: 'Join the conversation online', kind: 'social', url: 'https://example.org/social', order: 6 }
  ]);

  const counts = {
    booths: await BoothMapEntry.countDocuments({ event: ev }),
    awards: await AwardWinner.countDocuments({ event: ev }),
    quickLinks: await QuickLink.countDocuments({ event: ev })
  };
  console.log('Batch 24 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
