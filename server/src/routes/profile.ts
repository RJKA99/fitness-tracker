import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { UserModel } from '../models/User.js';
import { parseProfileFields } from '../utils/profileFields.js';

export const profileRouter = Router();
profileRouter.use(requireAuth);

// Same credential-guessing throttle as login/register (see routes/auth.ts)
// — this endpoint also checks a password, so it's an equivalent target.
const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Liikaa yrityksiä, yritä myöhemmin uudelleen' },
});

profileRouter.get('/', async (req, res) => {
  const user = await UserModel.findById(req.userId).select('heightCm birthDate sex activityLevel');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({
    profile: {
      heightCm: user.heightCm ?? null,
      birthDate: user.birthDate ?? null,
      sex: user.sex ?? null,
      activityLevel: user.activityLevel ?? null,
    },
  });
});

profileRouter.put('/', async (req, res) => {
  const profile = parseProfileFields(req.body);
  if (!profile.ok) {
    return res.status(400).json({ error: profile.error });
  }
  const user = await UserModel.findByIdAndUpdate(req.userId, profile.value, { new: true }).select(
    'heightCm birthDate sex activityLevel'
  );
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({
    profile: { heightCm: user.heightCm, birthDate: user.birthDate, sex: user.sex, activityLevel: user.activityLevel },
  });
});

export const AI_CONTEXT_MAX_LENGTH = 2000;

profileRouter.get('/ai-context', async (req, res) => {
  const user = await UserModel.findById(req.userId).select('aiContext aiContextUpdatedAt');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ text: user.aiContext ?? '', updatedAt: user.aiContextUpdatedAt ?? null });
});

profileRouter.put('/ai-context', async (req, res) => {
  const { text } = req.body ?? {};
  if (typeof text !== 'string' || text.length > AI_CONTEXT_MAX_LENGTH) {
    return res.status(400).json({ error: `text must be a string of at most ${AI_CONTEXT_MAX_LENGTH} characters` });
  }
  const user = await UserModel.findByIdAndUpdate(
    req.userId,
    { aiContext: text.trim(), aiContextUpdatedAt: new Date() },
    { new: true }
  ).select('aiContext aiContextUpdatedAt');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ text: user.aiContext ?? '', updatedAt: user.aiContextUpdatedAt ?? null });
});

profileRouter.put('/password', passwordChangeLimiter, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'currentPassword and newPassword (min 8 chars) are required' });
  }

  const user = await UserModel.findById(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Nykyinen salasana on väärin' });
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.status(204).send();
});
