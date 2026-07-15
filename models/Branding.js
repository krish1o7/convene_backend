// ===== CONVENE BACKEND: models/Branding.js =====
// Per-event organizer branding: the indigo-by-default brand palette, an optional
// logo, and a splash tagline. One document per event (enforced unique) so the
// app can fetch a single authoritative theme for the splash screen and headers.
import mongoose from 'mongoose';

const BrandingSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', unique: true, index: true },
    primaryColorHex: { type: String, default: '#4338CA' },
    accentColorHex: { type: String, default: '#B45309' },
    logoUrl: { type: String, default: '' },
    splashTagline: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Branding', BrandingSchema);
