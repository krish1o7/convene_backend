// ===== CONVENE BACKEND: seed-batch16.js =====
// Demo content for the Batch 16 domains (merch store, donations, glossary,
// dining reservations, photo spots, focus mode). Dining is future-anchored.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import MerchItem from './models/MerchItem.js';
import DonationCampaign from './models/DonationCampaign.js';
import DonationPledge from './models/DonationPledge.js';
import GlossaryTerm from './models/GlossaryTerm.js';
import DiningEvent from './models/DiningEvent.js';
import PhotoSpot from './models/PhotoSpot.js';
import FocusPrefs from './models/FocusPrefs.js';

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

  // ---- Merch Store ----
  await MerchItem.deleteMany({ event: ev });
  await MerchItem.create([
    { event: ev, name: 'CHI 2026 T-Shirt', description: 'Soft organic-cotton tee with the conference mark.', priceLabel: '$25', sizes: ['S', 'M', 'L', 'XL'], stock: 40, reservedBy: [{ user: me._id, size: 'M' }] },
    { event: ev, name: 'Enamel Pin Set', description: 'Set of three collectible pins.', priceLabel: '$12', sizes: [], stock: 60, reservedBy: [] },
    { event: ev, name: 'Conference Hoodie', description: 'Heavyweight hoodie, embroidered logo.', priceLabel: '$48', sizes: ['S', 'M', 'L', 'XL'], stock: 3, reservedBy: ids([ada, liang, priya]).map((u, i) => ({ user: u, size: ['S', 'M', 'L'][i] })) },
    { event: ev, name: 'Sticker Pack', description: 'Weatherproof vinyl stickers.', priceLabel: '$6', sizes: [], stock: 100, reservedBy: [] }
  ]);

  // ---- Donations ----
  await DonationCampaign.deleteMany({ event: ev });
  await DonationPledge.deleteMany({ event: ev });
  const camp = await DonationCampaign.create({
    event: ev, title: 'Student Travel Fund', description: 'Help students attend CHI 2026 who could not otherwise afford to travel.',
    goalCents: 500000, tiers: [{ label: 'Coffee', amountCents: 1000 }, { label: 'Supporter', amountCents: 5000 }, { label: 'Champion', amountCents: 25000 }]
  });
  await DonationPledge.create([
    { user: me._id, event: ev, campaign: camp._id, amountCents: 5000, anonymous: false },
    ...(ada ? [{ user: ada._id, event: ev, campaign: camp._id, amountCents: 25000, anonymous: false }] : []),
    ...(liang ? [{ user: liang._id, event: ev, campaign: camp._id, amountCents: 1000, anonymous: true }] : []),
    ...(priya ? [{ user: priya._id, event: ev, campaign: camp._id, amountCents: 5000, anonymous: false }] : [])
  ]);

  // ---- Glossary ----
  await GlossaryTerm.deleteMany({ event: ev });
  await GlossaryTerm.create([
    { event: ev, term: 'Human-Computer Interaction', acronym: 'HCI', definition: 'The study of how people interact with computers and the design of systems that support that interaction.', category: 'field' },
    { event: ev, term: 'Heuristic Evaluation', acronym: '', definition: 'A usability inspection method where evaluators judge an interface against recognized usability principles.', category: 'methods' },
    { event: ev, term: 'Think-Aloud Protocol', acronym: '', definition: 'A method where participants verbalize their thoughts while performing tasks, revealing their reasoning.', category: 'methods' },
    { event: ev, term: 'System Usability Scale', acronym: 'SUS', definition: 'A ten-item questionnaire giving a quick, comparable measure of perceived usability.', category: 'metrics' },
    { event: ev, term: 'Large Language Model', acronym: 'LLM', definition: 'A neural network trained on large text corpora to model and generate language.', category: 'AI' },
    { event: ev, term: 'Wizard of Oz', acronym: 'WoZ', definition: 'A prototyping technique where a human secretly simulates system responses to test an unbuilt feature.', category: 'methods' }
  ]);

  // ---- Dining Reservations (future) ----
  await DiningEvent.deleteMany({ event: ev });
  await DiningEvent.create([
    { event: ev, restaurant: 'Cal Pep', cuisine: 'Catalan tapas', description: 'Lively counter-service tapas — a local institution.', location: 'Plaça de les Olles 8', startTime: hoursFromNow(19), priceLevel: 2, capacity: 8, seats: ids([me, ada]) },
    { event: ev, restaurant: 'Disfrutar', cuisine: 'Modern tasting', description: 'Adventurous tasting menu (book early).', location: 'Carrer de Villarroel 163', startTime: hoursFromNow(26), priceLevel: 3, capacity: 6, seats: ids([liang]) },
    { event: ev, restaurant: 'Bar del Pla', cuisine: 'Spanish', description: 'Relaxed neighborhood spot, great for groups.', location: 'Carrer de Montcada 2', startTime: hoursFromNow(43), priceLevel: 1, capacity: 10, seats: [] }
  ]);

  // ---- Photo Spots ----
  await PhotoSpot.deleteMany({ event: ev });
  await PhotoSpot.create([
    { event: ev, name: 'The CHI 2026 Wall', description: 'The big branded photo wall.', location: 'Hall A entrance', hint: 'Best light in the morning.', visitedBy: ids([me]) },
    { event: ev, name: 'Rooftop Skyline', description: 'Panoramic city view from the terrace.', location: 'Level 4 terrace', hint: 'Golden hour is unbeatable.', visitedBy: ids([me, ada]) },
    { event: ev, name: 'The Poster Atrium Arch', description: 'The dramatic glass arch over the posters.', location: 'Poster atrium', hint: 'Shoot upward for the geometry.', visitedBy: [] },
    { event: ev, name: 'Sponsor Sculpture', description: 'The interactive light sculpture.', location: 'Exhibition Hall', hint: 'It changes color every minute.', visitedBy: [] }
  ]);

  // ---- Focus Mode (the demo user's prefs) ----
  await FocusPrefs.deleteMany({ event: ev });
  await FocusPrefs.create({ user: me._id, event: ev, quietStart: '21:00', quietEnd: '07:30', muteDuringSessions: true, focusMinutesToday: 50 });

  const counts = {
    merch: await MerchItem.countDocuments({ event: ev }),
    campaigns: await DonationCampaign.countDocuments({ event: ev }),
    pledges: await DonationPledge.countDocuments({ event: ev }),
    glossary: await GlossaryTerm.countDocuments({ event: ev }),
    dining: await DiningEvent.countDocuments({ event: ev }),
    photoSpots: await PhotoSpot.countDocuments({ event: ev })
  };
  console.log('Batch 16 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
