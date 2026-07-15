// ===== CONVENE BACKEND: models/User.js =====
import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    headline: { type: String, default: '' },
    affiliation: { type: String, default: '' },
    // Interests power the personalized "where should I be" recommendations.
    interests: { type: [String], default: [] }
  },
  { timestamps: true }
);

export default mongoose.model('User', UserSchema);
