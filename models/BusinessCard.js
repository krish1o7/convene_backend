// ===== CONVENE BACKEND: models/BusinessCard.js =====
// A digital business card — the attendee's shareable contact identity for an
// event. Each card is owner-scoped to a single user + event so a person can
// present a different face at different conferences (a different title, a
// different tagline). The card carries a small set of labeled links (website,
// scholar, LinkedIn, …) and a theme key the client uses to tint the preview.
// A card is created lazily from the user's profile the first time they open it.
import mongoose from 'mongoose';

// A single labeled link shown on the card (e.g. "Website" → https://…).
const CardLinkSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true, trim: true, maxlength: 400 }
  },
  { _id: false }
);

const BusinessCardSchema = new mongoose.Schema(
  {
    // The attendee who owns this card — reads and writes are restricted to them.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this card belongs to (cards are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // The name shown large on the card.
    displayName: { type: String, default: '', trim: true, maxlength: 120 },
    // Role / position line (e.g. "PhD Candidate").
    title: { type: String, default: '', trim: true, maxlength: 120 },
    // Affiliation / organisation (e.g. "IIT Jodhpur").
    org: { type: String, default: '', trim: true, maxlength: 160 },
    // Contact email surfaced on the card.
    email: { type: String, default: '', trim: true, maxlength: 160 },
    // Labeled links shown beneath the identity block.
    links: { type: [CardLinkSchema], default: [] },
    // A short one-liner / personal tagline.
    tagline: { type: String, default: '', trim: true, maxlength: 200 },
    // Theme key the client maps to a tint for the preview.
    theme: { type: String, default: 'indigo', trim: true, maxlength: 40 }
  },
  { timestamps: true }
);

// Exactly one card per user per event — also the primary read path.
BusinessCardSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('BusinessCard', BusinessCardSchema);
