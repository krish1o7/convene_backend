// ===== CONVENE BACKEND: models/WifiNetwork.js =====
// A venue WiFi network for an event — the credentials attendees need to get
// online in a given area of the conference venue. Each network is scoped to one
// area (e.g. "Main Hall", "Exhibit Floor", "Quiet Lounge") and carries an SSID,
// an optional password (open networks may have none), and an optional note for
// quirks (captive portal, device caps, eduroam guidance). Networks are static
// venue info published by organizers and read-only for attendees; there are no
// member writes in the route, so the connectivity tips are served alongside as a
// fixed set rather than stored per-document.
import mongoose from 'mongoose';

const WifiNetworkSchema = new mongoose.Schema(
  {
    // The event this network belongs to (WiFi info is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which part of the venue this network covers, e.g. "Main Hall".
    area: { type: String, required: true, trim: true, maxlength: 120 },
    // The network name attendees join.
    ssid: { type: String, required: true, trim: true, maxlength: 120 },
    // The shared password. Empty string for open networks (no password needed).
    password: { type: String, default: '', trim: true, maxlength: 160 },
    // An optional note: captive portal steps, band guidance, device limits, etc.
    note: { type: String, default: '', trim: true, maxlength: 400 }
  },
  { timestamps: true }
);

// The primary read path: an event's networks grouped by area, in a stable order.
WifiNetworkSchema.index({ event: 1, area: 1 });

export default mongoose.model('WifiNetwork', WifiNetworkSchema);
