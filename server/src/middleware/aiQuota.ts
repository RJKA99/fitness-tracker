import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { DailyAiUsageModel } from '../models/DailyAiUsage.js';

// Backstop shared across all users, checked before the per-user quota below.
// Deliberately generous relative to individual per-user limits (10) - this
// isn't meant to kick in during normal use, only if usage spikes well beyond
// what any reasonable number of real users would hit in a day.
const GLOBAL_DAILY_AI_LIMIT = 200;

export async function requireGlobalAiCapacity(_req: Request, res: Response, next: NextFunction) {
  const today = new Date().toISOString().slice(0, 10);

  // Ensure today's document exists before the guarded increment below -
  // idempotent, and a duplicate-key race on concurrent first-requests-of-
  // the-day is harmless (one upsert wins, the other is a no-op error we
  // can ignore since the doc exists either way by the time we read next).
  try {
    await DailyAiUsageModel.updateOne({ _id: today }, { $setOnInsert: { count: 0 } }, { upsert: true });
  } catch {
    // duplicate-key from a concurrent upsert — fine, the doc exists now.
  }

  const usage = await DailyAiUsageModel.findOneAndUpdate(
    { _id: today, count: { $lt: GLOBAL_DAILY_AI_LIMIT } },
    { $inc: { count: 1 } },
    { new: true }
  );

  if (!usage) {
    return res.status(503).json({
      error: 'AI-ominaisuus on tilapäisesti pois käytöstä (päivän kapasiteetti täynnä). Yritä huomenna.',
    });
  }

  next();
}

// Reserves one call against the user's quota atomically in a single Mongo
// operation (check-and-increment in one round trip), so two concurrent
// requests from the same user can't both pass a separate read-then-write
// check and push the counter past the limit. The reservation happens before
// the AI call runs, not after it succeeds — a failed provider call still
// costs a slot. That's a deliberate simplification: refunding on failure
// would need a second write (and its own race-condition handling) for a
// case that's rare in practice.
export async function requireAiQuota(req: Request, res: Response, next: NextFunction) {
  if (!req.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Admins (the app owner) aren't limited — only the global daily backstop
  // above applies to them.
  const caller = await UserModel.findById(req.userId).select('role');
  if (caller?.role === 'admin') return next();

  // $ifNull guards accounts created before these fields existed on the
  // schema — without it, a missing field on either side makes $lt false
  // and locks the user out immediately instead of defaulting to 0/10.
  const user = await UserModel.findOneAndUpdate(
    {
      _id: req.userId,
      $expr: { $lt: [{ $ifNull: ['$aiCallsUsed', 0] }, { $ifNull: ['$aiCallsLimit', 10] }] },
    },
    { $inc: { aiCallsUsed: 1 } },
    { new: true }
  );

  if (!user) {
    return res.status(429).json({
      error: 'AI-kutsujen kiintiö on käytetty. Ota yhteyttä saadaksesi lisää.',
    });
  }

  next();
}
