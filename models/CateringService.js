// ===== CONVENE BACKEND: models/CateringService.js =====
// A catering service — one scheduled meal or refreshment break inside an event
// (e.g. "Lunch — Day 1", a morning coffee break, an evening reception). Each
// service has a meal type, a location, a start/end window, and a menu: a list of
// dishes, each carrying its own allergen / dietary tags (e.g. V, VG, GF, Nuts)
// so attendees can scan for what fits their needs at a glance. Menu items are
// embedded subdocuments since they have no identity outside the meal they belong
// to.
import mongoose from 'mongoose';

// One dish on a meal's menu, with its allergen / dietary tags.
const MenuItemSchema = new mongoose.Schema(
  {
    // The dish name (e.g. "Roasted vegetable lasagne").
    name: { type: String, required: true, trim: true, maxlength: 160 },
    // Short allergen / diet codes shown as pills (e.g. "V", "VG", "GF", "Nuts").
    tags: [{ type: String, trim: true, maxlength: 24 }]
  },
  { _id: false }
);

const CateringServiceSchema = new mongoose.Schema(
  {
    // The event this meal belongs to (catering is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Human label for the service (e.g. "Lunch — Day 1").
    title: { type: String, required: true, trim: true, maxlength: 160 },
    // What kind of service this is, for the icon and grouping.
    mealType: {
      type: String,
      enum: ['breakfast', 'lunch', 'dinner', 'coffee', 'reception'],
      default: 'lunch'
    },
    // Where it's served (e.g. "Grand Ballroom Foyer").
    location: { type: String, default: '', trim: true, maxlength: 160 },
    // When service opens and closes.
    startTime: { type: Date, required: true },
    endTime: { type: Date },
    // The menu: a list of dishes, each with its own allergen / diet tags.
    menuItems: { type: [MenuItemSchema], default: [] }
  },
  { timestamps: true }
);

// The primary read path: an event's meals, in chronological order.
CateringServiceSchema.index({ event: 1, startTime: 1 });

export default mongoose.model('CateringService', CateringServiceSchema);
