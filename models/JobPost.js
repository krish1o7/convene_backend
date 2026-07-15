// ===== CONVENE BACKEND: models/JobPost.js =====
// An academic opportunity posted to an event's job board: postdocs, faculty
// lines, PhD positions, industry roles, internships. Each post is owned by its
// poster (so only they can take it down) and scoped to one event.
import mongoose from 'mongoose';

const JobPostSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    title: { type: String, required: true },
    org: { type: String, default: '' },
    kind: {
      type: String,
      enum: ['postdoc', 'faculty', 'phd', 'industry', 'internship'],
      default: 'postdoc',
      index: true
    },
    location: { type: String, default: '' },
    description: { type: String, default: '' },
    link: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('JobPost', JobPostSchema);
