// ===== CONVENE BACKEND: seed-batch23.js =====
// Demo content for the Batch 23 domains (goodie bag, app feedback, featured
// attendees, countdown milestones, newsletter). Room Directory is computed from
// sessions. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import GoodieItem from './models/GoodieItem.js';
import AppFeedback from './models/AppFeedback.js';
import FeaturedAttendee from './models/FeaturedAttendee.js';
import Milestone from './models/Milestone.js';
import NewsletterSub from './models/NewsletterSub.js';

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
  const ids = (arr) => arr.filter(Boolean).map((u) => u._id);

  // ---- Goodie Bag ----
  await GoodieItem.deleteMany({ event: ev });
  await GoodieItem.create([
    { event: ev, sponsor: 'ACM Digital Library', title: '3 months free DL access', description: 'Full digital library access for new members.', code: 'CHI-DL-3MO', kind: 'trial', limit: 0, claimedBy: [me._id] },
    { event: ev, sponsor: 'Adobe Research', title: '40% off Creative Cloud', description: 'Student and academic discount.', code: 'ADOBE40CHI', kind: 'discount', limit: 200, claimedBy: ids([ada, liang]) },
    { event: ev, sponsor: 'Convene', title: 'CHI 2026 wallpaper pack', description: 'High-res wallpapers for your devices.', code: 'WALLPAPER', kind: 'download', limit: 0, claimedBy: [] },
    { event: ev, sponsor: 'Local Cafe', title: 'Free coffee at the booth', description: 'Show this code at the sponsor cafe.', code: 'COFFEE-ON-US', kind: 'freebie', limit: 100, claimedBy: [] }
  ]);

  // ---- App Feedback (the demo user's own) ----
  await AppFeedback.deleteMany({ user: me._id, event: ev });
  await AppFeedback.create([
    { user: me._id, event: ev, kind: 'idea', area: 'Agenda', text: 'It would be great to export my agenda to Google Calendar in one tap.', status: 'seen' },
    { user: me._id, event: ev, kind: 'praise', area: 'Networking', text: 'The reciprocity nudges actually got me to follow up. Love it.', status: 'new' }
  ]);

  // ---- Featured Attendees ----
  await FeaturedAttendee.deleteMany({ event: ev });
  await FeaturedAttendee.create([
    { event: ev, name: 'Dr. Maya Alvarez', affiliation: 'Institute for Human-Centered Computing', blurb: 'Keynote speaker researching well-being metrics for AI systems.', topics: ['AI', 'Well-being'], order: 1 },
    { event: ev, name: 'Kojo Adeyemi', affiliation: 'University of Lagos', blurb: 'Leads work on prompt archaeology and interaction design.', topics: ['LLMs', 'Design'], order: 2 },
    { event: ev, name: 'Priya Nair', affiliation: 'Accessibility Lab', blurb: 'Championing accessible research tooling and inclusive design.', topics: ['Accessibility'], order: 3 }
  ]);

  // ---- Countdown Milestones (future) ----
  await Milestone.deleteMany({ event: ev });
  await Milestone.create([
    { event: ev, title: 'Doors open & registration', time: hoursFromNow(14), kind: 'opening' },
    { event: ev, title: 'Opening Keynote', time: hoursFromNow(16), kind: 'keynote' },
    { event: ev, title: 'Welcome Reception', time: hoursFromNow(22), kind: 'social' },
    { event: ev, title: 'Best Paper submissions due', time: hoursFromNow(30), kind: 'deadline' },
    { event: ev, title: 'Closing Plenary', time: hoursFromNow(54), kind: 'closing' }
  ]);

  // ---- Newsletter subscriptions ----
  await NewsletterSub.deleteMany({ user: me._id, event: ev });
  await NewsletterSub.create({ user: me._id, event: ev, topics: ['program', 'social', 'accessibility'] });

  const counts = {
    goodie: await GoodieItem.countDocuments({ event: ev }),
    appFeedback: await AppFeedback.countDocuments({ user: me._id, event: ev }),
    featured: await FeaturedAttendee.countDocuments({ event: ev }),
    milestones: await Milestone.countDocuments({ event: ev }),
    newsletterSubs: await NewsletterSub.countDocuments({ user: me._id, event: ev })
  };
  console.log('Batch 23 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
