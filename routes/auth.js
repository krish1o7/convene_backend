// ===== CONVENE BACKEND: routes/auth.js =====
// Reuses the researxr JWT auth flow, trimmed to the conference app's User.
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

const createToken = (userId) => jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: '30d' });

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  headline: user.headline,
  affiliation: user.affiliation,
  interests: user.interests || []
});

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, interests } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      interests: Array.isArray(interests) ? interests : []
    });
    const token = createToken(user._id);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password required' });
    }
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) return res.status(400).json({ message: 'Invalid credentials' });
    const token = createToken(user._id);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Login failed' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  return res.json(sanitizeUser(req.user));
});

// Update the signed-in user's interests (drives recommendations).
router.put('/me/interests', authMiddleware, async (req, res) => {
  const { interests } = req.body || {};
  req.user.interests = Array.isArray(interests) ? interests : [];
  await req.user.save();
  return res.json(sanitizeUser(req.user));
});

// Update the signed-in user's profile (name, headline, affiliation, interests).
router.put('/me', authMiddleware, async (req, res) => {
  const { name, headline, affiliation, interests } = req.body || {};
  if (typeof name === 'string' && name.trim()) req.user.name = name.trim();
  if (typeof headline === 'string') req.user.headline = headline;
  if (typeof affiliation === 'string') req.user.affiliation = affiliation;
  if (Array.isArray(interests)) req.user.interests = interests;
  await req.user.save();
  return res.json(sanitizeUser(req.user));
});

export default router;
