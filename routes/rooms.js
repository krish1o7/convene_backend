// ===== CONVENE BACKEND: routes/rooms.js =====
// Room Directory — a searchable directory of an event's rooms with "what's on
// now / next" in each. There is no Room model: rooms are derived from the
// event's Sessions. For each distinct room we surface the session currently
// running (its [startTime, endTime) contains the server's now) and the next
// upcoming session. Demo fallback: if no session is current in a room, we fall
// back to that room's earliest session as "now" so a room is never blank.
// Reading this directory is member-generated program content, so it is gated on
// EventMembership for the requested event.
import express from 'express';
import mongoose from 'mongoose';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a derived room for the client. Keyed by a stable `id` (the room name,
// which is the directory's natural key) so the iOS list can diff it.
const roomView = (room) => ({
  id: room.roomName,
  roomName: room.roomName,
  nowTitle: room.now ? room.now.title : '',
  nextTitle: room.next ? room.next.title : '',
  nextTime: room.next ? room.next.startTime : null
});

// GET /?event=  — the event's rooms, alphabetised, each annotated with what's on
// now (or the earliest session as a fallback) and what's next.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  // Authorization: the directory exposes the event's program, so only attendees
  // who have joined the event may read it.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to view its rooms' });
  }

  const sessions = await Session.find({ event, room: { $nin: ['', null] } })
    .sort({ startTime: 1 })
    .lean();

  const now = new Date();

  // Group sessions by room, preserving the startTime ascending order above.
  const byRoom = new Map();
  for (const s of sessions) {
    const key = s.room;
    if (!byRoom.has(key)) byRoom.set(key, []);
    byRoom.get(key).push(s);
  }

  const rooms = [];
  for (const [roomName, roomSessions] of byRoom) {
    // Current session: [startTime, endTime) contains now.
    const current = roomSessions.find(
      (s) => new Date(s.startTime) <= now && new Date(s.endTime) > now
    );
    // Next upcoming session for this room.
    const upcoming = roomSessions.find((s) => new Date(s.startTime) > now);

    // Demo fallback: if nothing is currently live in this room (e.g. the seeded
    // program's dates are not "today"), surface the room's earliest session as
    // "now" so the room is never blank.
    const nowSession = current || roomSessions[0] || null;

    rooms.push({ roomName, now: nowSession, next: upcoming || null });
  }

  rooms.sort((a, b) => a.roomName.localeCompare(b.roomName));
  res.json(rooms.map(roomView));
});

export default router;
