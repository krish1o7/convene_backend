// ===== CONVENE BACKEND: models/FloorMap.js =====
// Venue wayfinding. A floor map is a named schematic of a hall/level for an event,
// with an optional backing image and a set of labelled pins. Each pin carries a
// (x, y) coordinate expressed as a 0..1 fraction of the image/canvas so clients can
// place markers regardless of their render size.
import mongoose from 'mongoose';

const PinSchema = new mongoose.Schema(
  {
    label: { type: String, required: true }, // e.g. "Registration", "Coffee"
    room: { type: String, default: '' },     // e.g. "Hall A", "Level 2"
    x: { type: Number, default: 0.5 },        // 0..1 fraction across the map
    y: { type: Number, default: 0.5 }         // 0..1 fraction down the map
  },
  { _id: false }
);

const FloorMapSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    name: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    pins: { type: [PinSchema], default: [] }
  },
  { timestamps: true }
);

export default mongoose.model('FloorMap', FloorMapSchema);
