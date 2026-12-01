# Fitness Tracker

A mobile-first web app (PWA) for logging workouts, food, body weight, steps and supplements, with AI features built on the Claude API. I built it for my own training and use it every day on my iPhone. The UI is in Finnish.

**Live:** [fitness.robinkarlsson.fi](https://fitness.robinkarlsson.fi)

## Features

- **Workouts:** log strength, bodyweight and cardio sets. Unfinished workouts autosave and can be resumed, and workout templates make repeat sessions quick.
- **Workout plans:** an AI writes a plan from your own training history, in a fixed plain-text format. The app parses it with line-level error reporting, previews it, and then rotates through the plan workouts with sets × reps @ kg targets.
- **Food:** search the Finnish Fineli food database plus Open Food Facts, scan barcodes with the camera, log by grams or by piece, and save meal templates.
- **AI food logging:** take a photo of a meal or describe it by voice, and Claude estimates the portions and macros.
- **Progress:** weight and strength trends, an activity heatmap, streaks, personal-record callouts, and a written AI analysis of each exercise's history.
- **Step sync:** an iOS Shortcuts automation pushes the day's Apple Health step count to the API using a personal API key.
- **Data export** and account self-service.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router |
| Backend | Express, TypeScript, Mongoose |
| Database | MongoDB Atlas |
| AI | Anthropic Claude API (structured JSON output for food estimates) |
| Hosting | Vercel (static client + the Express app as one serverless function) |

## Engineering notes

- **Auth:** JWT in an httpOnly cookie for the browser, plus hashed, revocable Bearer API keys for the Shortcuts automation. The raw key is shown once and never stored.
- **AI cost control:** each AI request reserves a slot in a per-user daily quota with a single atomic MongoDB check-and-increment, so concurrent requests can't push past the limit. A global daily cap sits in front of that as a backstop.
- **Abuse protection:** registration is open but rate-limited per IP, and an admin panel manages users and quotas.
- **Historical accuracy:** food entries snapshot the nutrition values at logging time, so later edits to a food don't rewrite past days.
- **Serverless:** the MongoDB connection is cached across invocations and fails fast (10 s) instead of hanging when the cluster is unreachable.
- **Tests:** the plan-format parser and exercise matching are covered with `node:test` (`npm test -w server`).

## Project structure

```
client/   React SPA (pages, components, API client with a local cache)
server/   Express API: routes, Mongoose models, middleware, import/seed scripts
api/      Vercel entry point that wraps the Express app
docs/     Feature specs (e.g. workout plans)
```

## Running locally

Requirements: Node 20+ and a MongoDB database.

```bash
npm install
cp /dev/null .env.local   # then fill in the variables below
npm run seed:exercises    # seed the exercise catalog
npm run import:food       # import the Fineli food database (one-time)
npm run dev               # API + client with hot reload
```

`.env.local`:

```
MONGODB_URI=mongodb+srv://...
JWT_SECRET=<long random string>
ANTHROPIC_API_KEY=sk-ant-...   # optional, only needed for the AI features
```

## Data sources

- [Fineli](https://fineli.fi), the Finnish food composition database by THL (CC BY 4.0)
- [Open Food Facts](https://world.openfoodfacts.org) (ODbL)
