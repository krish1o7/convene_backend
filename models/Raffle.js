// ===== CONVENE BACKEND: models/Raffle.js =====
// A prize raffle (door-prize draw) inside an event. Attendees enter an open
// raffle; `entries` is a toggleable-by-add set of users, so each person counts
// exactly once and "did I enter?" is a cheap membership test. An organizer draws
// a single `winner` from the entrants, which closes the raffle (`open` flips to
// false and `drawnAt` is stamped). A raffle may carry an optional `sponsor`
// label (e.g. a sponsoring booth donating the prize).
import mongoose from 'mongoose';

const RaffleSchema = new mongoose.Schema(
  {
    // The event this raffle belongs to (raffles are event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The raffle's headline (e.g. "Closing Day Grand Prize").
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // What's up for grabs (e.g. "Mechanical keyboard").
    prize: { type: String, required: true, trim: true, maxlength: 200 },
    // Optional sponsor donating / backing the prize.
    sponsor: { type: String, trim: true, maxlength: 200, default: '' },
    // Whether the raffle is still accepting entries. Drawing a winner closes it.
    open: { type: Boolean, default: true },
    // The set of users who entered, added once per user (a set, never duplicated).
    entries: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // The drawn winner, null until an organizer draws. Set together with `open=false`.
    winner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // When the winner was drawn (stamped at draw time).
    drawnAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// The primary read path: an event's raffles, newest first.
RaffleSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('Raffle', RaffleSchema);
