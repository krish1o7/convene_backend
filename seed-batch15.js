// ===== CONVENE BACKEND: seed-batch15.js =====
// Demo content for the Batch 15 domains (family services, icebreakers, trivia,
// roundtables, interview slots, daily pulse). Time-based content is anchored to
// real future times; pulse uses today's calendar day so the aggregate is live.
// Run AFTER seed-chi.js + seed-extras.js + seed-batch7.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import User from './models/User.js';
import FamilyService from './models/FamilyService.js';
import Icebreaker from './models/Icebreaker.js';
import TriviaQuestion from './models/TriviaQuestion.js';
import TriviaAnswer from './models/TriviaAnswer.js';
import Roundtable from './models/Roundtable.js';
import InterviewSlot from './models/InterviewSlot.js';
import PulseResponse from './models/PulseResponse.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000);
const today = () => new Date().toISOString().slice(0, 10);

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

  // ---- Family Services ----
  await FamilyService.deleteMany({ event: ev });
  await FamilyService.create([
    { event: ev, kind: 'childcare', title: 'Supervised Childcare (ages 3-10)', description: 'Professional childcare during sessions.', location: 'Room 0.3', hours: 'Daily 08:30-18:00', bookable: true, startTime: hoursFromNow(16), capacity: 12, bookedBy: ids([me]) },
    { event: ev, kind: 'kids_activity', title: 'Kids STEM Workshop', description: 'Hands-on activities for ages 6-12.', location: 'Room 0.4', hours: 'Sat 10:00-12:00', bookable: true, startTime: hoursFromNow(30), capacity: 16, bookedBy: ids([ada]) },
    { event: ev, kind: 'nursing_room', title: 'Nursing Room', description: 'Private, comfortable space for parents.', location: 'Level 1, Room 1.4', hours: 'All event hours', bookable: false },
    { event: ev, kind: 'family_room', title: 'Family Lounge', description: 'Quiet space with seating and amenities.', location: 'Level 0 atrium', hours: 'All event hours', bookable: false },
    { event: ev, kind: 'stroller_parking', title: 'Stroller Parking', description: 'Secure stroller storage near registration.', location: 'Hall A coat check', hours: 'All event hours', bookable: false }
  ]);

  // ---- Networking Icebreakers ----
  await Icebreaker.deleteMany({ event: ev });
  await Icebreaker.create([
    { event: ev, text: 'What paper or talk changed how you think about your field?', category: 'research', favoritedBy: ids([me, ada]) },
    { event: ev, text: 'What problem do you wish more people were working on?', category: 'research', favoritedBy: ids([me]) },
    { event: ev, text: 'What is the best career advice you have ever ignored?', category: 'career', favoritedBy: ids([liang]) },
    { event: ev, text: 'If you had a sabbatical tomorrow, what would you build?', category: 'fun', favoritedBy: ids([]) },
    { event: ev, text: 'What is something you changed your mind about recently?', category: 'deep', favoritedBy: ids([priya, me]) },
    { event: ev, text: 'Coffee, tea, or "I run on conference adrenaline"?', category: 'fun', favoritedBy: ids([ada]) }
  ]);

  // ---- Conference Trivia ----
  await TriviaQuestion.deleteMany({ event: ev });
  await TriviaAnswer.deleteMany({ event: ev });
  const tq = await TriviaQuestion.create([
    { event: ev, prompt: 'What does the "CHI" in the CHI conference stand for?', choices: ['Computer-Human Interaction', 'Creative Human Insight', 'Cognitive Heuristics Institute', 'Connected Hardware Initiative'], correctIndex: 0, points: 10 },
    { event: ev, prompt: 'Roughly how many sessions are in this demo program?', choices: ['12', '24', '41', '90'], correctIndex: 2, points: 10 },
    { event: ev, prompt: 'Which is a classic HCI evaluation method?', choices: ['Gradient descent', 'Heuristic evaluation', 'Bubble sort', 'Carbon dating'], correctIndex: 1, points: 10 }
  ]);
  // demo user answered the first two (one right, one wrong); others answered some
  await TriviaAnswer.create([
    { user: me._id, event: ev, question: tq[0]._id, choiceIndex: 0, correct: true, pointsEarned: 10 },
    { user: me._id, event: ev, question: tq[1]._id, choiceIndex: 1, correct: false, pointsEarned: 0 },
    ...(ada ? [{ user: ada._id, event: ev, question: tq[0]._id, choiceIndex: 0, correct: true, pointsEarned: 10 }] : []),
    ...(ada ? [{ user: ada._id, event: ev, question: tq[1]._id, choiceIndex: 2, correct: true, pointsEarned: 10 }] : []),
    ...(liang ? [{ user: liang._id, event: ev, question: tq[2]._id, choiceIndex: 1, correct: true, pointsEarned: 10 }] : [])
  ]);

  // ---- Roundtable Discussions ----
  await Roundtable.deleteMany({ event: ev });
  await Roundtable.create([
    { event: ev, topic: 'Reproducibility in HCI research', host: 'Prof. M. Alvarez', location: 'Atrium Table A', startTime: hoursFromNow(17), capacity: 8, seats: ids([me, ada]) },
    { event: ev, topic: 'Careers: academia vs industry', host: 'Dr. K. Adeyemi', location: 'Atrium Table B', startTime: hoursFromNow(20), capacity: 8, seats: ids([liang]) },
    { event: ev, topic: 'Designing accessible research tools', host: 'Priya Nair', location: 'Hall C foyer', startTime: hoursFromNow(42), capacity: 10, seats: ids([priya]) }
  ]);

  // ---- Interview Scheduler ----
  await InterviewSlot.deleteMany({ event: ev });
  await InterviewSlot.create([
    { event: ev, recruiterName: 'Jordan Lee', company: 'Adobe Research', role: 'Research Scientist Intern', startTime: hoursFromNow(16), durationMin: 20, bookedBy: me._id, note: 'Bring a one-page summary of your work.' },
    { event: ev, recruiterName: 'Jordan Lee', company: 'Adobe Research', role: 'Research Scientist Intern', startTime: hoursFromNow(16.5), durationMin: 20, bookedBy: null, note: '' },
    { event: ev, recruiterName: 'Sam Rivera', company: 'Google Research', role: 'PhD Researcher', startTime: hoursFromNow(19), durationMin: 30, bookedBy: ada ? ada._id : null, note: '' },
    { event: ev, recruiterName: 'Sam Rivera', company: 'Google Research', role: 'PhD Researcher', startTime: hoursFromNow(19.5), durationMin: 30, bookedBy: null, note: '' }
  ]);

  // ---- Daily Pulse (today) ----
  await PulseResponse.deleteMany({ event: ev });
  const d = today();
  await PulseResponse.create([
    { user: me._id, event: ev, day: d, mood: 5, nps: 9 },
    ...(ada ? [{ user: ada._id, event: ev, day: d, mood: 4, nps: 8 }] : []),
    ...(liang ? [{ user: liang._id, event: ev, day: d, mood: 5, nps: 10 }] : []),
    ...(priya ? [{ user: priya._id, event: ev, day: d, mood: 3, nps: 6 }] : [])
  ]);

  const counts = {
    family: await FamilyService.countDocuments({ event: ev }),
    icebreakers: await Icebreaker.countDocuments({ event: ev }),
    trivia: await TriviaQuestion.countDocuments({ event: ev }),
    roundtables: await Roundtable.countDocuments({ event: ev }),
    interviews: await InterviewSlot.countDocuments({ event: ev }),
    pulse: await PulseResponse.countDocuments({ event: ev })
  };
  console.log('Batch 15 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
