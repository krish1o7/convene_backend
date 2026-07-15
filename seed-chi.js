// ===== CONVENE BACKEND: seed-chi.js =====
// A realistic ACM CHI 2026-style program: HCI tracks, plausible paper titles,
// authors, and PARALLEL sessions across rooms — so conflict detection and
// interest-based "where should I be" suggestions are meaningful at conference scale.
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

const authorsPool = [
  'A. Okeke', 'M. Tanaka', 'L. Fernández', 'R. Banerjee', 'S. Müller', 'J. Park',
  'D. Rossi', 'K. Adeyemi', 'N. Petrova', 'H. Nguyen', 'C. Larsson', 'P. Sharma',
  'E. Carter', 'Y. Chen', 'O. Hassan', 'T. Watanabe', 'G. Romano', 'V. Kapoor'
];
const a = (i, n = 2) => Array.from({ length: n }, (_, k) => authorsPool[(i * 3 + k) % authorsPool.length]);

// Curated CHI-style papers: [title, track, ...tags]
const papers = [
  ['Understanding the LLM-ification of CHI: A Systematic Review', 'Human-AI Interaction', 'llm', 'ai', 'meta-science'],
  ['Reporting and Reviewing LLM-Integrated Systems in HCI', 'Human-AI Interaction', 'llm', 'ai', 'methods'],
  ['Prompt Archaeology: How Users Reverse-Engineer Chatbots', 'Human-AI Interaction', 'llm', 'ai', 'ux'],
  ['When the Model Hesitates: Designing for AI Uncertainty', 'Human-AI Interaction', 'ai', 'uncertainty', 'design'],
  ['Co-Writing with Constraints: Steerable Text Interfaces', 'Human-AI Interaction', 'llm', 'writing', 'ai'],
  ['Beyond Alt-Text: Conversational Image Descriptions for BLV Users', 'Accessibility', 'accessibility', 'ai', 'vision'],
  ['Sign-Language Avatars in Live Captioned Meetings', 'Accessibility', 'accessibility', 'avatars', 'video'],
  ['Tactile Dashboards: Non-Visual Data Exploration', 'Accessibility', 'accessibility', 'visualization', 'haptics'],
  ['Quiet Spaces: Designing Sensory-Aware Venue Maps', 'Accessibility', 'accessibility', 'wayfinding', 'design'],
  ['Passive Sensing of Burnout from Wrist Wearables', 'Health & Wellbeing', 'health', 'wearables', 'sensing'],
  ['Calm Notifications for Chronic Pain Self-Management', 'Health & Wellbeing', 'health', 'notifications', 'design'],
  ['Mirror, Mirror: Reflective Journaling with On-Device LLMs', 'Health & Wellbeing', 'health', 'llm', 'wellbeing'],
  ['Connecting the Dots: AI-Generated Cross-Modal Links', 'Visualization', 'visualization', 'ai', 'documents'],
  ['Scrollytelling at Scale: Narrative Charts for Mobile', 'Visualization', 'visualization', 'mobile', 'storytelling'],
  ['Uncertainty Glyphs Revisited: A Perceptual Study', 'Visualization', 'visualization', 'perception', 'uncertainty'],
  ['Consent in Three Taps: Rethinking Permission Dialogs', 'Privacy & Security', 'privacy', 'mobile', 'consent'],
  ['Who Saw My Badge? Attendee Privacy at Hybrid Events', 'Privacy & Security', 'privacy', 'events', 'security'],
  ['Shoulder-Surfing in the Wild: Field Evidence from Transit', 'Privacy & Security', 'privacy', 'security', 'field-study'],
  ['Liquid Layouts: Designing for Foldable Uncertainty', 'Design', 'design', 'mobile', 'layout'],
  ['The Aesthetics of Slowness in Mobile Interfaces', 'Design', 'design', 'aesthetics', 'mobile'],
  ['Critique Bots: AI Feedback in Design Studios', 'Design', 'design', 'ai', 'education'],
  ['Procedural Empathy: Narrative Games for Perspective-Taking', 'Games & Play', 'games', 'narrative', 'empathy'],
  ['Speedrunning as Embodied Expertise', 'Games & Play', 'games', 'expertise', 'embodiment'],
  ['Playful Onboarding: Tutorials That Do Not Feel Like Tutorials', 'Games & Play', 'games', 'onboarding', 'ux'],
  ['Networking Without the Awkward: Reciprocity Nudges at Events', 'Social Computing', 'social', 'networking', 'events'],
  ['Lurkers, Posters, and the Long Tail of Community Health', 'Social Computing', 'social', 'community', 'moderation'],
  ['Moderation at Midnight: Volunteer Labor in Communities', 'Social Computing', 'social', 'moderation', 'labor'],
  ['HelpViz: Contextual Visual Tutorials from Text Instructions', 'Tangible & Embodied', 'tangible', 'tutorials', 'mobile'],
  ['Mid-Air Haptics for Eyes-Free Wayfinding', 'Tangible & Embodied', 'haptics', 'wayfinding', 'tangible'],
  ['Shape-Changing Badges as Ambient Status Displays', 'Tangible & Embodied', 'tangible', 'ambient', 'events'],
  ['Worked Examples in the Age of Code Assistants', 'Learning & Education', 'education', 'llm', 'programming'],
  ['Peer Review as Pedagogy: Scaffolding Student Critique', 'Learning & Education', 'education', 'peer-review', 'design'],
  ['Spaced Repetition Meets the Lock Screen', 'Learning & Education', 'education', 'memory', 'mobile'],
  ['Indoor Localization with Consumer LiDAR Scans', 'Ubicomp & Sensing', 'localization', 'sensing', 'ar'],
  ['Where Should I Be? Conflict-Aware Conference Scheduling', 'Ubicomp & Sensing', 'recsys', 'events', 'scheduling'],
  ['Crowd-Density Heatmaps from Wi-Fi Association Logs', 'Ubicomp & Sensing', 'sensing', 'events', 'privacy'],
  ['Presence Without Nausea: Vection Mitigation in Mobile VR', 'VR & AR', 'vr', 'perception', 'mobile'],
  ['Annotating Reality: Persistent AR Notes for Posters', 'VR & AR', 'ar', 'annotation', 'events'],
  ['The Cocktail Party Problem in Social VR', 'VR & AR', 'vr', 'social', 'audio']
];

const day = (d) => `2026-04-${String(12 + d).padStart(2, '0')}`; // Apr 13–15
const at = (d, h, m = 0) => new Date(`${day(d)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
const rooms = ['Hall A', 'Hall B', 'Hall C', 'Hall D'];
const slots = [[1, 9, 0], [1, 11, 0], [1, 14, 0], [1, 16, 0], [2, 9, 0], [2, 11, 0], [2, 14, 0], [2, 16, 0], [3, 9, 0], [3, 11, 0]];

const run = async () => {
  await mongoose.connect(MONGO_URI);

  // Reset: make CHI 2026 the single demo conference.
  await Event.deleteMany({});
  await Session.deleteMany({});
  await ContentAsset.deleteMany({});
  await Sponsor.deleteMany({});
  await Booth.deleteMany({});

  const name = 'ACM CHI 2026';
  const event = await Event.create({
    name,
    slug: slugify(name),
    joinCode: 'CHI2026',
    description: 'The ACM CHI Conference on Human Factors in Computing Systems. Sample program seeded for Convene.',
    mode: 'hybrid',
    locationName: 'Centre de Convencions Internacional de Barcelona',
    timezone: 'Europe/Madrid',
    startDate: at(1, 9),
    endDate: at(3, 17)
  });

  // Opening keynote (single track).
  await Session.create({
    event: event._id, title: 'Opening Keynote: Designing for Human Flourishing in an AI World',
    abstract: 'Plenary keynote.', track: 'Plenary', room: 'Hall A', speakers: ['Prof. M. Alvarez'],
    tags: ['keynote', 'ai', 'vision'], startTime: at(1, 8), endTime: at(1, 9)
  });

  // Schedule papers into parallel slots/rooms (sequential awaits).
  for (let i = 0; i < papers.length; i++) {
    const [title, track, ...tags] = papers[i];
    const [d, h, m] = slots[Math.floor(i / rooms.length) % slots.length];
    const room = rooms[i % rooms.length];
    const start = at(d, h, m);
    const end = new Date(start.getTime() + 90 * 60000); // 90-min paper session block
    await Session.create({
      event: event._id, title, abstract: `${track} · ${tags.join(', ')}.`,
      track, room, speakers: a(i, 1 + (i % 3)), tags,
      startTime: start, endTime: end
    });
  }

  await Session.create({
    event: event._id, title: 'Closing Plenary: The Next Decade of CHI', abstract: 'Plenary.',
    track: 'Plenary', room: 'Hall A', speakers: ['CHI 2026 Chairs'], tags: ['keynote', 'vision'],
    startTime: at(3, 12), endTime: at(3, 13)
  });

  // On-demand recording for the keynote.
  const keynote = await Session.findOne({ event: event._id, track: 'Plenary' });
  if (keynote) {
    await ContentAsset.create({ event: event._id, session: keynote._id, title: `${keynote.title} — recording`, assetType: 'recording', url: 'https://example.com/chi2026-keynote', availableAfter: keynote.endTime });
  }

  // Sponsors / exhibitors.
  for (const s of [
    { companyName: 'ACM Digital Library', tier: 'platinum', booth: 'Booth 1' },
    { companyName: 'Google Research', tier: 'gold', booth: 'Booth 5' },
    { companyName: 'Microsoft Research', tier: 'gold', booth: 'Booth 6' },
    { companyName: 'Adobe Research', tier: 'silver', booth: 'Booth 11' }
  ]) {
    const sponsor = await Sponsor.create({ event: event._id, companyName: s.companyName, tier: s.tier, description: `${s.companyName} at CHI 2026.` });
    await Booth.create({ sponsor: sponsor._id, event: event._id, name: s.booth, type: 'both', locationText: s.booth });
  }

  const total = await Session.countDocuments({ event: event._id });
  console.log(`Seeded "${name}" with ${total} sessions across 11 tracks + sponsors (event ${event._id}).`);
  await mongoose.disconnect();
};

run().catch((err) => { console.error(err); process.exit(1); });
