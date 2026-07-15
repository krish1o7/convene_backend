// ===== CONVENE BACKEND: models/PlaylistTrack.js =====
// A track on an event's collaborative social playlist. Attendees add songs (a
// title + artist) and upvote ones they want to hear at the socials; `upvotes`
// is a toggleable set of users, so each person counts exactly once and "did I
// vote?" is a cheap membership test. The track records who added it so it can be
// attributed in the UI and only the adder may remove it. The board is
// event-scoped: each event has its own playlist.
import mongoose from 'mongoose';

const PlaylistTrackSchema = new mongoose.Schema(
  {
    // The event this track belongs to (the playlist is event-scoped).
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // The attendee who added the track — attributed in the UI and the only
    // person allowed to delete it.
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The song title.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // The performing artist.
    artist: { type: String, required: true, trim: true, maxlength: 200 },
    // The set of users who upvoted, toggled on upvote and counted for the badge.
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

// The primary read path: an event's tracks, newest first (most-upvoted ordering
// is applied in the route after projection).
PlaylistTrackSchema.index({ event: 1, createdAt: -1 });

export default mongoose.model('PlaylistTrack', PlaylistTrackSchema);
