// ===== CONVENE BACKEND: seed-batch25.js =====
// Demo content for the Batch 25 domains (meal pre-order, group photo, mentorship
// feedback, lead scanner). Live Captions (Translated) reads TranscriptLine and
// Conference Wrapped is computed. Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import MealPreorderSlot from './models/MealPreorderSlot.js';
import MealPreorderChoice from './models/MealPreorderChoice.js';
import GroupPhotoSlot from './models/GroupPhotoSlot.js';
import MentorshipFeedback from './models/MentorshipFeedback.js';
import ScannedLead from './models/ScannedLead.js';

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

  // ---- Meal Pre-order (future slots; demo user chose one) ----
  await MealPreorderSlot.deleteMany({ event: ev });
  await MealPreorderChoice.deleteMany({ event: ev });
  const slots = await MealPreorderSlot.create([
    { event: ev, mealLabel: 'Lunch — Day 1', startTime: hoursFromNow(16), options: [
      { key: 'veg-wrap', name: 'Grilled vegetable wrap', tags: ['V'] },
      { key: 'chicken', name: 'Roast chicken bowl', tags: ['GF'] },
      { key: 'chickpea', name: 'Chickpea salad', tags: ['VG', 'GF'] }
    ] },
    { event: ev, mealLabel: 'Dinner — Day 1', startTime: hoursFromNow(24), options: [
      { key: 'pasta', name: 'Wild mushroom pasta', tags: ['V'] },
      { key: 'fish', name: 'Pan-seared fish', tags: ['GF'] },
      { key: 'curry', name: 'Vegetable curry', tags: ['VG', 'GF', 'Nuts'] }
    ] }
  ]);
  await MealPreorderChoice.create({ user: me._id, event: ev, slot: slots[0]._id, optionKey: 'chickpea' });

  // ---- Group Photo (future slots; demo user reserved one) ----
  await GroupPhotoSlot.deleteMany({ event: ev });
  await GroupPhotoSlot.create([
    { event: ev, title: 'All-attendees group photo', location: 'Main staircase', startTime: hoursFromNow(20), capacity: 500, reservedBy: [me._id] },
    { event: ev, title: 'First-timers photo', location: 'Atrium', startTime: hoursFromNow(21), capacity: 80, reservedBy: [] },
    { event: ev, title: 'Accessibility community photo', location: 'Hall C foyer', startTime: hoursFromNow(28), capacity: 60, reservedBy: [] }
  ]);

  // ---- Mentorship Feedback (the demo user's own) ----
  await MentorshipFeedback.deleteMany({ user: me._id, event: ev });
  await MentorshipFeedback.create([
    { user: me._id, event: ev, mentorName: 'Liang Wei', rating: 5, helpful: true, notes: 'Incredibly generous with feedback on my paper figures.' },
    { user: me._id, event: ev, mentorName: 'Priya Nair', rating: 4, helpful: true, notes: 'Great pointers on accessible prototyping; would book again.' }
  ]);

  // ---- Lead Scanner (the demo user as a sponsor rep) ----
  await ScannedLead.deleteMany({ event: ev });
  await ScannedLead.create([
    { event: ev, repUser: me._id, attendeeName: 'Ada Okonkwo', company: 'CHI University', interest: 'hot', note: 'Wants a follow-up demo of the ML kit.' },
    { event: ev, repUser: me._id, attendeeName: 'Liang Wei', company: 'Viz Lab', interest: 'warm', note: 'Interested but evaluating options.' },
    { event: ev, repUser: me._id, attendeeName: 'A. Student', company: 'State U', interest: 'cold', note: 'Grabbed swag, low intent.' }
  ]);

  const counts = {
    mealSlots: await MealPreorderSlot.countDocuments({ event: ev }),
    groupPhotos: await GroupPhotoSlot.countDocuments({ event: ev }),
    mentorFeedback: await MentorshipFeedback.countDocuments({ user: me._id, event: ev }),
    scannedLeads: await ScannedLead.countDocuments({ event: ev })
  };
  console.log('Batch 25 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
