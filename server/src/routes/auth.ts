import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel } from '../models/User.js';
import { WeightEntryModel } from '../models/WeightEntry.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { setAuthCookie, clearAuthCookie } from '../utils/cookies.js';
import { parseProfileFields } from '../utils/profileFields.js';
import { startOfDay } from '../utils/dates.js';

export const authRouter = Router();

// Single-user app: registration only works once, before any account exists.
authRouter.post('/register', async (req, res) => {
  const { email, password, weightKg } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'email and password (min 8 chars) are required' });
  }
  if (typeof weightKg !== 'number' || weightKg <= 0) {
    return res.status(400).json({ error: 'weightKg must be a positive number' });
  }
  const profile = parseProfileFields(req.body);
  if (!profile.ok) {
    return res.status(400).json({ error: profile.error });
  }

  const existingAny = await UserModel.findOne({});
  if (existingAny) {
    return res.status(403).json({ error: 'An account already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({ email: email.toLowerCase(), passwordHash, ...profile.value });
  await WeightEntryModel.create({ userId: user._id, date: startOfDay(new Date()), weightKg });

  setAuthCookie(req, res, signToken(user._id.toString()));
  res.status(201).json({ user: { id: user._id, email: user.email } });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  setAuthCookie(req, res, signToken(user._id.toString()));
  res.json({ user: { id: user._id, email: user.email } });
});

authRouter.post('/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.status(204).send();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(req.userId).select('email');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: { id: user._id, email: user.email } });
});
