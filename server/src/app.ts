import express from 'express';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.js';
import { exercisesRouter } from './routes/exercises.js';
import { workoutsRouter } from './routes/workouts.js';
import { foodEntriesRouter } from './routes/foodEntries.js';
import { weightEntriesRouter } from './routes/weightEntries.js';
import { stepEntriesRouter } from './routes/stepEntries.js';
import { supplementEntriesRouter } from './routes/supplementEntries.js';
import { foodsRouter } from './routes/foods.js';
import { profileRouter } from './routes/profile.js';
import { apiKeysRouter } from './routes/apiKeys.js';
import { workoutTemplatesRouter } from './routes/workoutTemplates.js';
import { mealTemplatesRouter } from './routes/mealTemplates.js';
import { exportRouter } from './routes/export.js';
import { aiRouter } from './routes/ai.js';
import { adminRouter, adminClaimRouter } from './routes/admin.js';
import { plansRouter } from './routes/plans.js';
import { getDb } from './db.js';
import { forwardAsyncErrors } from './utils/asyncErrors.js';

export const app = express();

app.set('trust proxy', 1);
// 4mb (not the default 100kb) to fit the base64-encoded food-photo uploads
// used by /api/ai/estimate-food — stays under Vercel's serverless body ceiling.
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

// Defense-in-depth headers: no embedding (clickjacking), no MIME sniffing,
// and no referrer leakage to other origins — there's no third-party embed
// or cross-origin asset use that needs anything looser.
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(async (_req, _res, next) => {
  try {
    await getDb();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null }));
app.use('/api/auth', authRouter);
app.use('/api/exercises', exercisesRouter);
app.use('/api/workouts', workoutsRouter);
app.use('/api/food-entries', foodEntriesRouter);
app.use('/api/weight-entries', weightEntriesRouter);
app.use('/api/step-entries', stepEntriesRouter);
app.use('/api/supplement-entries', supplementEntriesRouter);
app.use('/api/foods', foodsRouter);
app.use('/api/profile', profileRouter);
app.use('/api/api-keys', apiKeysRouter);
app.use('/api/workout-templates', workoutTemplatesRouter);
app.use('/api/meal-templates', mealTemplatesRouter);
app.use('/api/export', exportRouter);
app.use('/api/ai', aiRouter);
app.use('/api/plans', plansRouter);
app.use('/api/admin', adminClaimRouter);
app.use('/api/admin', adminRouter);

forwardAsyncErrors(app);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // A malformed id or value in the URL/body (Mongoose CastError) is the
  // caller's mistake, not a server failure.
  if (err instanceof Error && err.name === 'CastError') {
    return res.status(400).json({ error: 'Virheellinen tunniste tai arvo' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
