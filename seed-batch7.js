// ===== CONVENE BACKEND: seed-batch7.js =====
// Demo content for the Batch 7 domains (group spaces, office hours, lost & found,
// live reactions, attendee needs, giveaways) so every new screen has data on the
// device walk. Run AFTER seed-chi.js + seed-extras.js.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import Event from './models/Event.js';
import User from './models/User.js';
import Session from './models/Session.js';
import Sponsor from './models/Sponsor.js';
import EventMembership from './models/EventMembership.js';
import GroupSpace from './models/GroupSpace.js';
import GroupMessage from './models/GroupMessage.js';
import OfficeHourSlot from './models/OfficeHourSlot.js';
import LostItem from './models/LostItem.js';
import Reaction from './models/Reaction.js';
import AttendeeNeeds from './models/AttendeeNeeds.js';
import Giveaway from './models/Giveaway.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

// Find-or-create a lightweight demo user to act as a host / member / reactor.
async function ensureUser(name, email, interests = []) {
  let u = await User.findOne({ email });
  if (!u) {
    const passwordHash = await bcrypt.hash('pass1234', 10);
    u = await User.create({ name, email, passwordHash, interests });
  }
  return u;
}

const run = async () => {
  await mongoose.connect(MONGO_URI);
  const event = await Event.findOne({ joinCode: 'CHI2026' });
  if (!event) { console.error('CHI event not found — run seed-chi.js first'); process.exit(1); }
  const ev = event._id;

  const me = await User.findOne({ email: 'chi@test.com' }) || await User.findOne();
  if (!me) { console.error('No demo user — run seed-chi.js first'); process.exit(1); }

  // A small cast for hosts / members / reactors.
  const ada = await ensureUser('Ada Okonkwo', 'ada@chi.demo', ['llm', 'accessibility']);
  const liang = await ensureUser('Liang Wei', 'liang@chi.demo', ['visualization', 'hci']);
  const priya = await ensureUser('Priya Nair', 'priya@chi.demo', ['accessibility', 'haptics']);
  const cast = [me, ada, liang, priya];

  // Make the demo user an organizer so organizer-gated actions (e.g. publishing
  // giveaways) are exercisable, and ensure the cast are event members.
  await EventMembership.findOneAndUpdate(
    { user: me._id, event: ev },
    { $set: { role: 'organizer' } },
    { upsert: true }
  );
  for (const u of [ada, liang, priya]) {
    await EventMembership.findOneAndUpdate(
      { user: u._id, event: ev },
      { $setOnInsert: { role: 'attendee' } },
      { upsert: true }
    );
  }

  // Wipe prior Batch 7 demo content for this event so re-runs are idempotent.
  await Promise.all([
    GroupSpace.deleteMany({ event: ev }), GroupMessage.deleteMany({}),
    OfficeHourSlot.deleteMany({ event: ev }), LostItem.deleteMany({ event: ev }),
    Reaction.deleteMany({}), AttendeeNeeds.deleteMany({ event: ev }),
    Giveaway.deleteMany({ event: ev })
  ]);

  // ---- Group Spaces (demo user joined two of them) ----
  const groups = await GroupSpace.create([
    { event: ev, name: 'LLM + HCI Reading Group', topic: 'Papers on language models for interaction', members: [me._id, ada._id, liang._id] },
    { event: ev, name: 'Accessibility Advocates', topic: 'Inclusive design, WCAG, assistive tech', members: [me._id, priya._id] },
    { event: ev, name: 'First-Timers @ CHI', topic: 'Newcomers finding their way around', members: [ada._id, priya._id] },
    { event: ev, name: 'Visualization Lounge', topic: 'Charts, perception, and viz tooling', members: [liang._id] }
  ]);
  await GroupMessage.create([
    { group: groups[0]._id, author: ada._id, body: 'Anyone going to the LLM agents session at 2pm?' },
    { group: groups[0]._id, author: liang._id, body: 'Yes! Want to grab coffee after and compare notes?' },
    { group: groups[1]._id, author: priya._id, body: 'Sharing the WCAG 2.2 cheat sheet in the resources channel.' }
  ]);

  // ---- Office Hours (future slots; one already booked by the demo user) ----
  const base = new Date(event.startDate || Date.now());
  const slotAt = (dayOffset, hour) => {
    const d = new Date(base); d.setDate(d.getDate() + dayOffset); d.setHours(hour, 0, 0, 0); return d;
  };
  await OfficeHourSlot.create([
    { event: ev, host: ada._id, hostName: ada.name, topic: 'LLM evaluation methods', startTime: slotAt(0, 11), durationMin: 15 },
    { event: ev, host: ada._id, hostName: ada.name, topic: 'LLM evaluation methods', startTime: slotAt(0, 12), durationMin: 15 },
    { event: ev, host: liang._id, hostName: liang.name, topic: 'Designing viz studies', startTime: slotAt(1, 10), durationMin: 20 },
    { event: ev, host: priya._id, hostName: priya.name, topic: 'Accessible prototyping', startTime: slotAt(1, 14), durationMin: 15, bookedBy: me._id }
  ]);

  // ---- Lost & Found ----
  await LostItem.create([
    { event: ev, reporter: ada._id, kind: 'lost', title: 'Blue water bottle', description: 'Hydro Flask with stickers', location: 'Hall B', status: 'open' },
    { event: ev, reporter: liang._id, kind: 'found', title: 'USB-C charger', description: 'Found near the poster atrium', location: 'Atrium', status: 'open' },
    { event: ev, reporter: priya._id, kind: 'lost', title: 'Conference badge (Priya N.)', description: 'Name badge on a green lanyard', location: 'Registration', status: 'resolved' }
  ]);

  // ---- Live Reactions (on the first session) ----
  const firstSession = await Session.findOne({ event: ev }).sort({ startTime: 1 });
  if (firstSession) {
    const emojis = ['clap', 'heart', 'fire', 'clap', 'idea', 'heart', 'clap'];
    let i = 0;
    for (const u of cast) {
      // two reactions each, varied
      await Reaction.create({ session: firstSession._id, user: u._id, emoji: emojis[i++ % emojis.length] });
      await Reaction.create({ session: firstSession._id, user: u._id, emoji: emojis[i++ % emojis.length] });
    }
  }

  // ---- Attendee Needs (the demo user's own row) ----
  await AttendeeNeeds.create({
    user: me._id, event: ev,
    dietary: ['Vegetarian', 'Nut allergy'],
    accessibility: ['Captions', 'Quiet space'],
    notes: 'Prefer aisle seating near the front for lip-reading.'
  });

  // ---- Giveaways (from an existing sponsor) ----
  const sponsor = await Sponsor.findOne({ event: ev });
  if (sponsor) {
    await Giveaway.create([
      { sponsor: sponsor._id, event: ev, title: 'Limited CHI 2026 enamel pin', description: 'Collectible pin — first 100 at the booth.', code: 'PIN2026', limit: 100 },
      { sponsor: sponsor._id, event: ev, title: 'Mechanical keyboard raffle', description: 'Drop your badge at the booth to enter.', code: 'KEYS', limit: 0 }
    ]);
  }

  const counts = {
    groups: await GroupSpace.countDocuments({ event: ev }),
    officeHours: await OfficeHourSlot.countDocuments({ event: ev }),
    lostFound: await LostItem.countDocuments({ event: ev }),
    reactions: await Reaction.countDocuments({}),
    needs: await AttendeeNeeds.countDocuments({ event: ev }),
    giveaways: await Giveaway.countDocuments({ event: ev })
  };
  console.log('Batch 7 demo content seeded:', counts);
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e); process.exit(1); });
