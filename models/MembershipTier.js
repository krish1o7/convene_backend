// ===== CONVENE BACKEND: models/MembershipTier.js =====
// A membership tier for an event's society — a pledge-style way to "join the
// society" with no real payment. Each tier is editorial: a name, a display-only
// price label (e.g. "Free", "$45 / year"), an ordered list of benefits, and a
// sort `order` so the client renders them low-to-high. Tiers are event-scoped so
// each event can present its own society levels. The set of who joined which
// tier lives in MembershipJoin, not here, so a tier card can show a member count
// without mutating the tier on every join.
import mongoose from 'mongoose';

const MembershipTierSchema = new mongoose.Schema(
  {
    // The event whose society this tier belongs to (tiers are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The tier's display name, e.g. "Student", "Member", "Patron".
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // A display-only price label. No charge is ever made — joining is a pledge.
    priceLabel: { type: String, default: 'Free', trim: true, maxlength: 60 },
    // The ordered perks shown as a bulleted list on the tier card.
    benefits: [{ type: String, trim: true, maxlength: 200 }],
    // Sort key so tiers render in a stable, intended order (low → high).
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// The primary read path: an event's tiers in display order.
MembershipTierSchema.index({ event: 1, order: 1 });

export default mongoose.model('MembershipTier', MembershipTierSchema);
