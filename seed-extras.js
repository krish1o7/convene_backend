// ===== CONVENE BACKEND: seed-extras.js =====
// Adds demo content for the newer domains so every screen has data when testing.
// Run AFTER seed-chi.js (it needs the CHI event + a sponsor + a user).
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import Sponsor from './models/Sponsor.js';
import Announcement from './models/Announcement.js';
import InfoPage from './models/InfoPage.js';
import Survey from './models/Survey.js';
import Offer from './models/Offer.js';
import JobPost from './models/JobPost.js';
import HuntTask from './models/HuntTask.js';
import Branding from './models/Branding.js';
import Poster from './models/Poster.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

const run = async () => {
  await mongoose.connect(MONGO_URI);
  const event = await Event.findOne({ joinCode: 'CHI2026' });
  if (!event) { console.error('CHI event not found — run seed-chi.js first'); process.exit(1); }
  const ev = event._id;
  const user = await User.findOne();
  const author = user ? user._id : undefined;
  const sponsor = await Sponsor.findOne({ event: ev });

  await Promise.all([
    Announcement.deleteMany({ event: ev }), InfoPage.deleteMany({ event: ev }),
    Survey.deleteMany({ event: ev }), Offer.deleteMany({ event: ev }),
    JobPost.deleteMany({ event: ev }), HuntTask.deleteMany({ event: ev }), Branding.deleteMany({ event: ev })
  ]);

  await Announcement.create([
    { event: ev, author, title: 'Welcome to CHI 2026!', body: 'Registration opens at 08:00 in Hall A. Grab your badge and coffee.', pinned: true },
    { event: ev, author, title: 'Room change: Hall C → Hall D', body: 'The 14:00 Accessibility session moved to Hall D.', pinned: false },
    { event: ev, author, title: 'Conference dinner tonight', body: 'Join us at 19:30 at the rooftop terrace. Bring your badge.', pinned: false }
  ]);

  await InfoPage.create([
    { event: ev, title: 'Getting to the venue', icon: 'tram.fill', body: 'Metro L9 to Zona Universitària, then a 5-min walk. Taxis ~€25 from the airport.', category: 'travel', order: 1 },
    { event: ev, title: 'Venue layout', icon: 'building.2.fill', body: 'Halls A–D on level 0; posters in the Atrium; sponsors in the Exhibition Hall.', category: 'venue', order: 2 },
    { event: ev, title: 'Coffee & lunch', icon: 'cup.and.saucer.fill', body: 'Coffee breaks at 10:30 and 15:30. Lunch served 12:30–14:00 in the Atrium.', category: 'food', order: 3 },
    { event: ev, title: 'Wifi & support', icon: 'wifi', body: 'Network: CHI2026 · password at registration. Help desk in Hall A.', category: 'general', order: 4 }
  ]);

  await Survey.create({
    event: ev, title: 'Day 1 Feedback',
    questions: [
      { text: 'How would you rate Day 1 overall?', type: 'rating' },
      { text: 'What was your favorite session?', type: 'text' },
      { text: 'Anything we can improve?', type: 'text' }
    ]
  });

  const farFuture = new Date('2027-12-31');
  if (sponsor) {
    await Offer.create([
      { sponsor: sponsor._id, event: ev, title: '30% off ACM membership', description: 'Renew or join at the booth.', code: 'CHIACM30', expiresAt: farFuture },
      { sponsor: sponsor._id, event: ev, title: 'Free dataset credits', description: 'Visit the booth for $200 in cloud credits.', code: 'CHICLOUD', expiresAt: farFuture }
    ]);
  }

  await Poster.deleteMany({ event: ev });
  await Poster.create([
    { event: ev, title: 'Tactile Overlays for Museum Accessibility', authors: ['P. Nair', 'S. Müller'], abstract: '3D-printed tactile overlays paired with audio descriptions for blind museum visitors.', boardNumber: 'P-12', tags: ['accessibility', 'tangible'] },
    { event: ev, title: 'LLM-Assisted Qualitative Coding', authors: ['S. Gupta'], abstract: 'A tool that suggests qualitative codes from interview transcripts and lets researchers refine them.', boardNumber: 'P-27', tags: ['llm', 'methods', 'ai'] },
    { event: ev, title: 'Haptic Wayfinding for Transit Hubs', authors: ['T. Iyer', 'K. Adeyemi'], abstract: 'A wristband that guides travelers through busy stations using directional haptics.', boardNumber: 'P-33', tags: ['haptics', 'wayfinding'] },
    { event: ev, title: 'Privacy Nudges in Group Chats', authors: ['N. Petrova'], abstract: 'Lightweight nudges that warn users before oversharing in large group conversations.', boardNumber: 'P-41', tags: ['privacy', 'social'] }
  ]);

  await JobPost.create([
    { event: ev, postedBy: author, title: 'Postdoc in Human-AI Interaction', org: 'ETH Zürich', kind: 'postdoc', location: 'Zürich, CH', description: 'Two-year postdoc on interpretable AI interfaces.', link: 'https://example.edu/postdoc' },
    { event: ev, postedBy: author, title: 'Assistant Professor, HCI', org: 'NUS', kind: 'faculty', location: 'Singapore', description: 'Tenure-track faculty position in HCI.', link: 'https://example.edu/faculty' },
    { event: ev, postedBy: author, title: 'Research Intern, Accessibility', org: 'Apple', kind: 'internship', location: 'Cupertino, US', description: 'Summer internship on accessible interactions.', link: 'https://example.com/intern' }
  ]);

  await HuntTask.create([
    { event: ev, title: 'Visit the ACM booth', code: 'ACM', points: 10, hint: 'Exhibition Hall, Booth 1' },
    { event: ev, title: 'Attend the opening keynote', code: 'KEYNOTE', points: 15, hint: 'Hall A, 08:00' },
    { event: ev, title: 'Make a new connection', code: 'CONNECT', points: 20, hint: 'Use the Network tab' },
    { event: ev, title: 'See a poster', code: 'POSTER', points: 10, hint: 'The Atrium' }
  ]);

  await Branding.create({ event: ev, primaryColorHex: '#4338CA', accentColorHex: '#B45309', logoUrl: '', splashTagline: 'Human Factors in Computing Systems' });

  console.log('Seeded demo extras (announcements, info pages, survey, offers, jobs, hunt tasks, branding) for CHI 2026.');
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
