import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { UserModel } from '../models/User.js';
import { parseProfileFields } from '../utils/profileFields.js';

export const profileRouter = Router();
profileRouter.use(requireAuth);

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
