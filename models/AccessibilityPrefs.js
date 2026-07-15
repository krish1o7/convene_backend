// ===== CONVENE BACKEND: models/AccessibilityPrefs.js =====
// One accessibility profile per attendee. These four switches are honored
// across every Convene surface, so inclusive design is a setting the user
// owns rather than a guess the app makes. `user` is unique: each account has
// exactly one document, created lazily with conservative defaults.
import mongoose from 'mongoose';

const AccessibilityPrefsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },

    // Global type scale applied to body copy throughout the app.
    textScale: {
      type: String,
      enum: ['default', 'large', 'xlarge'],
      default: 'default'
    },

    // Boost foreground/background contrast for low-vision readability.
    highContrast: { type: Boolean, default: false },

    // Suppress non-essential animation and parallax.
    reduceMotion: { type: Boolean, default: false },

    // Show captions on video/streamed sessions without being asked each time.
    captionsDefault: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model('AccessibilityPrefs', AccessibilityPrefsSchema);
