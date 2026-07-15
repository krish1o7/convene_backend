// ===== CONVENE BACKEND: routes/paperdiscuss.js =====
// Paper Discussions — threaded discussion on proceedings papers / sessions.
// Attendees of an event open a session ("paper") and read its comment thread,
// post a top-level comment or reply to another, optionally anonymously. The list
// comes back as a flat, oldest-first array carrying each comment's parent id so
// the client can assemble the tree; each comment is annotated with the author's
// display name (withheld for anonymous posts) and whether it's the signed-in
// user's. Only members of the event may post; only the author may delete.
import express from 'express';
import mongoose from 'mongoose';
import PaperComment from '../models/PaperComment.js';
import Session from '../models/Session.js';
import EventMembership from '../models/EventMembership.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape a comment for the client, keyed by `id` and annotated for the signed-in
// user. The author's name is withheld for anonymous posts (but `isMine` still
// works, since identity is resolved server-side).
const commentView = (c, me) => {
  const mine = String(c.author && (c.author._id || c.author)) === me;
  return {
    id: String(c._id),
    text: c.text,
    anonymous: !!c.anonymous,
    authorName: c.anonymous
      ? 'Anonymous'
      : (c.author && c.author.name ? c.author.name : 'Attendee'),
    parent: c.parent ? String(c.parent) : null,
    isMine: mine,
    createdAt: c.createdAt
  };
};

// GET /?event=&session=  — a session's comments, oldest first, each annotated
// with its author's name, parent id, and whether it's mine.
router.get('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  // Authorization: only attendees of the event may read its discussion (prevents
  // IDOR — reading another event's threads by id without joining).
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to read the discussion' });
  }
  const comments = await PaperComment.find({ event, session })
    .sort({ createdAt: 1 })
    .populate('author', 'name');
  res.json(comments.map((c) => commentView(c, me)));
});

// POST /  {event, session, text, parent, anonymous}  — post a comment or reply.
// Only members of the event may post.
router.post('/', async (req, res) => {
  const me = String(req.user._id);
  const { event, session, text, parent, anonymous } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  if (!session || !mongoose.isValidObjectId(session)) {
    return res.status(400).json({ message: 'Valid session required' });
  }
  if (!text || !text.trim()) return res.status(400).json({ message: 'Comment text required' });

  // Authorization: only members of the event may post in its discussions.
  const member = await EventMembership.findOne({ user: req.user._id, event });
  if (!member) {
    return res.status(403).json({ message: 'Join this event to join the discussion' });
  }

  // The session must exist and belong to this event (no cross-event posting).
  const sess = await Session.findOne({ _id: session, event });
  if (!sess) return res.status(404).json({ message: 'Session not found for this event' });

  // If replying, the parent must exist within the same session so a reply can't
  // be grafted onto another paper's thread.
  let parentId = null;
  if (parent) {
    if (!mongoose.isValidObjectId(parent)) {
      return res.status(400).json({ message: 'Invalid parent comment' });
    }
    const parentComment = await PaperComment.findOne({ _id: parent, session });
    if (!parentComment) return res.status(404).json({ message: 'Parent comment not found' });
    parentId = parentComment._id;
  }

  const comment = await PaperComment.create({
    event,
    session,
    author: req.user._id,
    anonymous: !!anonymous,
    text: text.trim(),
    parent: parentId
  });

  res.json(commentView({ ...comment.toObject(), author: req.user }, me));
});

// DELETE /:id  — remove a comment. Author only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid comment' });
  }
  const comment = await PaperComment.findById(req.params.id);
  if (!comment) return res.status(404).json({ message: 'Comment not found' });

  // Authorization: only the author may delete their comment (prevents IDOR).
  if (String(comment.author) !== me) {
    return res.status(403).json({ message: 'Not your comment' });
  }

  await comment.deleteOne();
  res.json({ ok: true, id: String(comment._id) });
});

export default router;
