// ===== CONVENE BACKEND: seed.js =====
// Loads one realistic multi-track conference so the app has something to show.
// Deliberately includes PARALLEL sessions in the same time slot so conflict
// detection and "where should I be" recommendations are demoable.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Event from './models/Event.js';
import Session from './models/Session.js';
import ContentAsset from './models/ContentAsset.js';
import Sponsor from './models/Sponsor.js';
import Booth from './models/Booth.js';
import { slugify } from './utils/slugify.js';

dotenv.config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

// Build a Date for day 1 / day 2 of the conference at a given hour:minute.
const day1 = '2026-09-14';
const day2 = '2026-09-15';
const at = (day, h, m = 0) => new Date(`${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);

const run = async () => {
  await mongoose.connect(MONGO_URI);

  const name = 'Convene Demo Conference 2026';
  const slug = slugify(name);
  await Event.deleteOne({ slug });
  const event = await Event.create({
    name,
    slug,
    description: 'A sample multi-track conference seeded for the Convene app.',
    mode: 'hybrid',
    locationName: 'Bangalore International Exhibition Centre',
    timezone: 'Asia/Kolkata',
    startDate: at(day1, 9),
    endDate: at(day2, 17)
  });

  await Session.deleteMany({ event: event._id });

  // Each slot has 3 parallel tracks so users must choose (and may conflict).
  const sessions = [
    // Day 1, 09:00 keynote (single track)
    { title: 'Opening Keynote: The Next Decade of HCI', track: 'Plenary', room: 'Hall A', day: day1, h: 9, dur: 60, tags: ['hci', 'keynote', 'vision'], speakers: ['Dr. A. Rao'] },

    // Day 1, 10:30 slot — 3 parallel
    { title: 'Indoor Localization with Consumer LiDAR', track: 'Systems', room: 'Hall A', day: day1, h: 10, m: 30, dur: 45, tags: ['sensing', 'localization', 'ar'], speakers: ['M. Chen'] },
    { title: 'LLMs for Personalized Recommendation', track: 'AI', room: 'Hall B', day: day1, h: 10, m: 30, dur: 45, tags: ['ai', 'llm', 'recsys'], speakers: ['S. Gupta'] },
    { title: 'Accessible Event Design', track: 'Design', room: 'Hall C', day: day1, h: 10, m: 30, dur: 45, tags: ['accessibility', 'design', 'ux'], speakers: ['P. Nair'] },

    // Day 1, 13:30 slot — 3 parallel
    { title: 'On-Device ML with Core ML', track: 'Mobile', room: 'Hall A', day: day1, h: 13, m: 30, dur: 45, tags: ['ml', 'ios', 'mobile'], speakers: ['R. Shankar'] },
    { title: 'Networking Reciprocity at Scale', track: 'Social', room: 'Hall B', day: day1, h: 13, m: 30, dur: 45, tags: ['networking', 'social', 'recsys'], speakers: ['L. Wong'] },
    { title: 'Wayfinding and Spatial UX', track: 'Design', room: 'Hall C', day: day1, h: 13, m: 30, dur: 45, tags: ['ar', 'design', 'ux', 'localization'], speakers: ['T. Iyer'] },

    // Day 2, 09:30 slot — 3 parallel
    { title: 'SwiftUI Architecture in Production', track: 'Mobile', room: 'Hall A', day: day2, h: 9, m: 30, dur: 45, tags: ['ios', 'swiftui', 'mobile'], speakers: ['R. Shankar'] },
    { title: 'Embeddings for Conference Scheduling', track: 'AI', room: 'Hall B', day: day2, h: 9, m: 30, dur: 45, tags: ['ai', 'llm', 'recsys', 'scheduling'], speakers: ['S. Gupta'] },
    { title: 'Sponsor ROI and Lead Intent', track: 'Business', room: 'Hall C', day: day2, h: 9, m: 30, dur: 45, tags: ['sponsor', 'roi', 'business'], speakers: ['K. Mehta'] },

    // Day 2, 11:30 closing panel (single track)
    { title: 'Closing Panel: What Conferences Should Be', track: 'Plenary', room: 'Hall A', day: day2, h: 11, m: 30, dur: 60, tags: ['keynote', 'vision', 'hci'], speakers: ['Panel'] }
  ];

  const created = [];
  for (const s of sessions) {
    const start = at(s.day, s.h, s.m || 0);
    const end = new Date(start.getTime() + s.dur * 60000);
    created.push(await Session.create({
      event: event._id,
      title: s.title,
      abstract: `${s.track} track session. Topics: ${s.tags.join(', ')}.`,
      track: s.track,
      room: s.room,
      speakers: s.speakers,
      tags: s.tags,
      startTime: start,
      endTime: end
    }));
  }

  // On-demand recordings for the plenary sessions, available after they finish.
  await ContentAsset.deleteMany({ event: event._id });
  for (const session of created.filter((s) => s.track === 'Plenary')) {
    await ContentAsset.create({
      event: event._id,
      session: session._id,
      title: `${session.title} — recording`,
      assetType: 'recording',
      url: 'https://example.com/recording',
      availableAfter: session.endTime
    });
  }

  // Sponsors + booths.
  await Sponsor.deleteMany({ event: event._id });
  const sponsorSpecs = [
    { companyName: 'Nimbus Cloud', tier: 'platinum', description: 'Edge AI infrastructure.', booth: 'Booth 1' },
    { companyName: 'PaperPilot', tier: 'gold', description: 'Reference management, reimagined.', booth: 'Booth 7' },
    { companyName: 'BadgeWorks', tier: 'silver', description: 'On-site check-in hardware.', booth: 'Booth 12' }
  ];
  for (const spec of sponsorSpecs) {
    const sponsor = await Sponsor.create({
      event: event._id,
      companyName: spec.companyName,
      tier: spec.tier,
      description: spec.description
    });
    await Booth.create({ sponsor: sponsor._id, event: event._id, name: spec.booth, type: 'both', locationText: spec.booth });
  }

  console.log(`Seeded "${name}" with ${created.length} sessions + recordings + ${sponsorSpecs.length} sponsors (event id ${event._id}).`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
