import { randomUUID } from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { UserModel } from '../models/User.js';
import { WeightEntryModel } from '../models/WeightEntry.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { setAuthCookie, clearAuthCookie } from '../utils/cookies.js';
import { parseProfileFields } from '../utils/profileFields.js';
import { startOfDay } from '../utils/dates.js';

export const authRouter = Router();

// Credential-guessing throttle for the two endpoints that check a password.
// Best-effort on serverless (counters are per warm instance, not global),
// but still meaningfully slows down a script hammering a single instance.
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Liikaa yrityksiä, yritä myöhemmin uudelleen' },
});

// A bcrypt hash of a random value — compared against when the account
// doesn't exist, so a login attempt always pays the same bcrypt cost and
// a timing side-channel can't be used to enumerate whether an email is
// registered.
const DUMMY_HASH = bcrypt.hashSync(randomUUID(), 10);

// Single-user app: registration only works once, before any account exists.
authRouter.post('/register', credentialsLimiter, async (req, res) => {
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

authRouter.post('/login', credentialsLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const user = await UserModel.findOne({ email: email.toLowerCase() });
  // Always runs bcrypt against *something* — comparing against a dummy hash
  // when there's no such user — so response time doesn't reveal whether the
  // email is registered.
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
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
