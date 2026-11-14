import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { UserModel } from '../models/User.js';
import { cleanupExercises } from '../utils/exerciseCleanup.js';

// Self-service one-time bootstrap: the first account to call this becomes
// admin, same "only works once" pattern already used for /api/auth/register
// (see routes/auth.ts). Needed because the production MONGODB_URI is a
// Vercel "Sensitive" env var — write-only once set, so there's no way to
// run a one-off script against the real database to flip this by hand.
export const adminClaimRouter = Router();
adminClaimRouter.use(requireAuth);
adminClaimRouter.post('/claim', async (req, res) => {
  const existingAdmin = await UserModel.findOne({ role: 'admin' });
  if (existingAdmin) {
    return res.status(403).json({ error: 'An admin already exists' });
  }
  const user = await UserModel.findByIdAndUpdate(req.userId, { role: 'admin' }, { new: true }).select(
    'email role'
  );
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/users', async (_req, res) => {
  const users = await UserModel.find()
    .select('email role aiCallsUsed aiCallsLimit createdAt')
    .sort({ createdAt: -1 });
  res.json({ users });
});

// Grants more AI calls by raising the limit by `delta` (default 10) — adds
// on top of the current limit rather than resetting usage, so repeated
// grants stack instead of each call overwriting the last.
adminRouter.post('/users/:id/grant-quota', async (req, res) => {
  const { id } = req.params;
  if (!Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  const delta = typeof req.body?.delta === 'number' && req.body.delta > 0 ? req.body.delta : 10;

  const user = await UserModel.findByIdAndUpdate(
    id,
    { $inc: { aiCallsLimit: delta } },
    { new: true }
  ).select('email role aiCallsUsed aiCallsLimit');
  if (!user) return res.status(404).json({ error: 'User not found' });

  res.json({ user });
});

// Preview (apply: false) or run (apply: true) the exercise catalog cleanup —
// see utils/exerciseCleanup.ts.
adminRouter.post('/cleanup-exercises', async (req, res) => {
  res.json(await cleanupExercises(req.body?.apply === true));
});
