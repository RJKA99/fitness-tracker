# Workout plans — spec

Status: draft for review · 2026-11-15

## 1. Goal

Let an AI write a training plan from the user's own data, import it into the app, and have the app follow it flexibly:

- **AI writes the plan.** The app exports training data plus a ready-made prompt, either generating the plan in-app or copying the prompt to an external AI chat. The plan comes back as plain text in a fixed format.
- **One active plan at a time.** Earlier plans are archived along with their results.
- **No fixed weekdays.** The plan is a set of workouts done in rotation, roughly 4–6 per week. The app suggests whichever plan workout has gone longest without being done, and the user can always pick another one.
- **Targets are sets × reps @ kg** (or minutes for cardio). They are shown as targets and never saved as results.
- **The plan adapts.** Target weights rise or fall based on what was actually lifted, so the plan stays useful after the first few weeks.

**Non-goals for v1:** RPE/RIR, rest timers, supersets, periodisation blocks inside one plan, multiple parallel plans, sharing plans between users.

## 2. Concepts

| Term (UI) | Meaning |
|---|---|
| **Ohjelma** (plan) | Named set of plan workouts with an optional duration and pace. One is `active`; the others are `archived`. |
| **Ohjelman treeni** (plan workout) | One rotation slot, e.g. "Jalkatreeni 1". It is an ordered list of plan exercises. |
| **Ohjelman liike** (plan exercise) | An exercise with a target. It is either **core** (`*`) or **optional** (`-`). |
| **Tavoite** (target) | `sets × repsMin–repsMax @ kg`, `sets × reps` (bodyweight), or `minutes` (cardio). |
| **Toteuma** (actual) | The sets the user typed into the workout. Only these count as results and progress data. |

## 3. Plan text format (v1)

This is the single format for import, AI output and export. It is meant to be easy for an AI to produce, still readable and hand-editable on a phone, and strict enough to parse without guessing.

```
# Kevät 2027
Kesto: 8 viikkoa
Tahti: 4–6 treeniä / vko
Tavoite: pakarat ja selkä, hauikset toissijaisia

## Jalkatreeni 1
* Hack squat: 3 × 8–10 @ 80 kg
* Bootybuilder: 3 × 10–12 @ 64 kg
- Polven koukistaja: 3 × 10–12 @ 55 kg
- Kaapelipotkut: 3 × 12–15 @ 10 kg (per jalka)
* Portaat: 30 min
> Lämmittely 5 min ennen kyykkyä

## Selkätreeni
* Lat pulldown machine: 4 × 10–12 @ 85 kg
* Ylätaljaselkä kapea ote: 3 × 8–10 @ 75 kg
- Facepull: 3 × 12–15 @ 50 kg

## Vatsat kotona
* Bicycle rutistukset: 3 × 20–25
* Jalkojennosto maasta: 3 × 15–20
- Heel touch: 3 × 40
```

### Grammar

Lines are trimmed. Blank lines and lines starting with `//` are ignored.

| Line | Rule |
|---|---|
| `# <name>` | Plan name. Required, exactly once, and must be the first non-blank line. |
| `Kesto: <n> viikkoa` | Optional, 1–26. This is informational: when the duration is reached, the app suggests generating the next plan. |
| `Tahti: <a>–<b> treeniä / vko` | Optional weekly pace. Used for the "on track this week" display. |
| `<Key>: <text>` before the first `##` | Any other key–value line (e.g. `Tavoite:`) is stored as plan notes and shown on the plan page. |
| `## <workout name>` | Starts a plan workout. 1–8 per plan. Names must be unique within the plan. |
| `* <exercise>: <target>` | Core exercise. Each workout needs 1–12 exercises in total and at least one core exercise. |
| `- <exercise>: <target>` | Optional exercise, which can be skipped on a short day. |
| `> <text>` | Note attached to the preceding exercise, or to the workout if it comes directly after `##`. |

### Targets

| Form | Example | Meaning |
|---|---|---|
| `S × R1–R2 @ W kg` | `3 × 8–10 @ 80 kg` | Weighted with a rep range |
| `S × R @ W kg` | `5 × 5 @ 100 kg` | Weighted with fixed reps (R1 = R2) |
| `S × R1–R2` / `S × R` | `3 × 15–20` | Reps only (bodyweight) |
| `M min` | `30 min` | Cardio duration |

These variations are all accepted:
- `×`, `x` or `X` between sets and reps.
- `–`, `-` or `—` in ranges.
- A decimal comma or point (`22,5 kg`).
- An optional space before `kg`.
- A trailing `(…)` free-text note (e.g. `(per jalka)`).

Limits: S 1–10, R 1–100 with R1 ≤ R2, W 0–500, M 1–180. Anything outside them is a line error.

### Parsing behaviour

- The parser is a pure shared module (`shared/planFormat.ts`), used by both client and server, with unit tests (vitest).
- It returns `{ plan, errors: [{ line, message }] }` and **never auto-corrects**. The import preview shows errors with their line numbers in Finnish, e.g. "Rivi 7: tavoitetta ei tunnistettu — odotettiin esim. 3 × 8–10 @ 80 kg".
- **Exporting:** an active plan exports in the same format, using the **current adaptive targets**, so a plan survives a round trip.

## 4. Getting a plan: AI generation and export

There is one prompt builder on the server (`buildPlanPrompt(userId)`), with two ways to use it:

1. **"✨ Luo ohjelma AI:lla"**: generates the plan in-app with one Claude API call, which counts against the AI quota. The output text goes straight into the import preview (§5). It is never activated without the preview.
2. **"📋 Kopioi AI:lle"**: copies the same prompt to the clipboard for any AI chat. The user pastes the answer back into the import box.

### Prompt contents

These go in, in order, kept under ~20k characters:

1. **Instructions:** "write a plan in exactly this format", the format spec from §3 with one example, and the rules: use existing exercise names where possible, 3–6 plan workouts, rotation without weekdays, and mark 2–3 core exercises per workout.
2. **Oma tilanne:** the user's own text.
3. **Basics:** age, sex, height, and the weight trend over 30 days.
4. **Exercise catalogue:** names and categories.
5. **Recent training:** the last 8 weeks, one line per session (`2026-11-12 "Rinta- ja käsitreeni": Penkkipunnerrus 90×5,90×5; …`).
6. **Progress summary:** from `/workouts/progress`, giving the %/month rate per exercise, plateaus, and the fastest and lagging exercises.
7. **The current plan, if one is active:** its text with current targets, adherence (sessions per week), and how targets changed, e.g. "Hack squat 80 → 85 kg, Vinopenkkilaite 30 → 27,5 kg".

## 5. Import flow

1. **Paste:** the user pastes text, or arrives with AI-generated text, on *Treeni → Ohjelma → Tuo ohjelma*.
2. **Parse:** errors are listed per line. Import is blocked until they're fixed: the user edits the text in place and the preview re-parses live.
3. **Match exercises.** Each exercise line gets one of these states:
   - ✓ **Exact:** the name matches ignoring case and spacing (the same rule `POST /exercises` uses).
   - ✓ **Alias:** a name the user has mapped before (see below).
   - ≈ **Suggestion:** a close fuzzy match, shown as "Hack-kyykky → Hack squat?" with a dropdown. It is **never applied automatically**; the user confirms it, picks another exercise, or creates a new one.
   - ＋ **New:** no match was found. The exercise is created on import, after the user picks a category, which defaults to a category guessed from the target form.

   Every confirmed mapping is saved as an alias (`ExerciseAlias`), so the same AI wording matches automatically next time.
4. **Summary:** "4 treeniä, 19 liikettä, 2 uutta liikettä". Pressing **Ota käyttöön** archives the current active plan (setting its `endedAt`) and activates the new one.

## 6. Data model

New collections; no destructive migration.

```ts
Plan {
  userId: ObjectId
  name: string
  notes: { key: string; value: string }[]     // Tavoite: …, other header lines
  durationWeeks?: number
  pace?: { min: number; max: number }          // Tahti
  status: 'active' | 'archived'                // partial unique index: one active per user
  sourceText: string                           // original imported text
  startedAt: Date
  endedAt?: Date
  workouts: {
    key: string                                // stable id (nanoid), survives renames
    name: string
    note?: string
    exercises: {
      exerciseId: ObjectId
      core: boolean
      sets: number
      repsMin?: number; repsMax?: number       // absent for cardio
      weightKg?: number                        // absent for bodyweight/cardio
      minutes?: number                         // cardio only
      note?: string
      // adaptive state (§9)
      currentWeightKg?: number                 // starts = weightKg
      currentRepsMin?: number; currentRepsMax?: number  // bodyweight progression
      missStreak: number
      targetHistory: { date: Date; from: number; to: number; reason: 'progress' | 'deload' | 'manual' }[]
    }[]
  }[]
}

ExerciseAlias { userId, alias /* normalized */, exerciseId }   // unique (userId, alias)

// Per-user exercise settings. The Exercise catalog is shared between users,
// so machine-specific values can't live on Exercise itself.
ExerciseSetting { userId, exerciseId, weightStepKg?: number }  // unique (userId, exerciseId)
```

`weightStepKg` is the smallest weight change the user's machine or dumbbells allow, e.g. 2,5 or 5 or 7. It is set in two places, both writing the same setting:
- **Workout screen:** tapping the target line, e.g. "Painoaskel: 2,5 kg ▾".
- **Plan page:** in the exercise rows.

When it isn't set, the default table in §9 applies.

These optional fields are added to `Workout`:

```ts
planId?: ObjectId
planWorkoutKey?: string
entries[].target?: { sets, repsMin?, repsMax?, weightKg?, minutes? }   // snapshot at start
entries[].optional?: boolean
```

**The target is stored next to the actual sets, never in them.** `entries[].sets` starts empty for plan workouts. This fixes the current problem where planned values could be saved as if they had been performed.

## 7. Rotation: "Seuraavaksi"

The next workout is computed without AI, so it's free, instant and deterministic:

- For each plan workout, take the date it was last done: the latest `done` Workout that either has that `planWorkoutKey` **or** has the same name, ignoring case and spacing. So a "Selkätreeni" created manually, before or during the plan, counts toward the rotation too.
- **Suggestion:** the workout that has gone longest without being done. One that has never been done comes first, and ties go to plan order.
- **Tänään card:** "Seuraavaksi: **Selkätreeni** · viimeksi 6 pv sitten" with an **Aloita** button. Under it, "Valitse toinen" lists every plan workout with its days since last done.
- **Aloita:** creates a `planned` Workout dated today from the plan workout, with targets snapshotted and sets empty, then opens it. It becomes the in-progress workout, so the Treeni tab and the Jatka card from the earlier change apply.
- **Pace:** if `Tahti` is set, the card shows "Tällä viikolla 3 / 4–6". This is informational only and never nags.
- **AI suggestion:** "✨ Ehdota treeni" stays available for off-plan days.

## 8. Workout screen with a plan

The workout screen changes like this for plan workouts:

- **Target and last result per exercise:**
  `Tavoite 3 × 8–10 @ 80 kg · Viimeksi 80 × 10, 10, 9`
- **Inputs:** the set inputs start **empty**, with the target weight and rep range as placeholders. A small **＝** button on each set row fills in the target weight and the top of the rep range, so you only edit what differed.
- **Optional exercises:** these appear under a collapsed "Valinnaiset (2)". A workout done with only its core exercises still counts as done for the rotation.
- **Off-plan changes:** exercises can be added or removed freely. Added exercises are saved without a target.
- **Saving:** the existing finish flow is used as-is, including dropping empty sets and the PR banner.

## 9. Adaptive targets (double progression)

Targets are evaluated when a plan workout is marked done, per exercise that has a target and at least one logged set.

**Weighted (`S × R1–R2 @ W`)**, with W being `currentWeightKg`:

| Result this session | Effect |
|---|---|
| All S sets done at ≥ W, each with reps ≥ R2 | **Progress:** W += one step, missStreak = 0 |
| All S sets at ≥ W, reps within R1–R2 | Keep W, missStreak = 0 (building reps) |
| Any set at W with reps < R1 | missStreak += 1. At 2 → **deload** (below), missStreak = 0 |
| Heavier than W, all sets ≥ R1 | W = the weight actually used (the user's own choice wins) |
| Lighter than W | No change: a light day is not a miss |

**Step:** the exercise's `weightStepKg` setting (§6). When none is set, the default is 1 kg when W < 25 kg, 2,5 kg for 25–100 kg and 5 kg above 100 kg. **Progress** adds one step.

**Deload:** W drops by 5 %, rounded to the nearest step, and always by at least one step. For example, 57,5 kg with a 2,5 kg step drops to 55 kg, 20 kg with a 1 kg step drops to 19 kg, and 140 kg with a 5 kg step drops to 135 kg.

**Reps-only (`S × R1–R2`):** these are **maintenance** exercises by default. Bodyweight work is there to get a workout done without a gym, not to chase ever-higher rep counts. Their targets stay fixed, they never get a stuck flag, and they change only when the next AI plan changes them.

**Cardio (`M min`):** the target stays fixed in v1.

### Stuck flag ("Jumissa")

A deload only lowers the weight. The **stuck flag** is a separate signal that something isn't working and the exercise should be changed. A weighted plan exercise is flagged when either of these holds:

- **No progress:** no target increase and no new best estimated 1RM in its last 4 sessions in the plan.
- **Regression:** the exercise's trend from the Kehitys algorithm (`ratePerMonth`) is below −1 %/month, with at least 3 sessions.

The flag shows as a "Jumissa" badge on the plan page and on the exercise's target line in the workout screen. It is listed in the AI prompt (§4) as "exercises to rethink", so the next plan can swap them or change the rep range. It clears when the target goes up or a new best estimated 1RM is logged.

After finishing, a banner shows the changes next to the PR banner: "↑ Hack squat: seuraavalla kerralla 82,5 kg · ↓ Vinopenkkilaite 27,5 kg". Every change is appended to `targetHistory`, which feeds the next AI prompt (§4) and the archive summary (§10).

## 10. Plan page and archive

**Treeni → Ohjelma** shows:
- **Active plan:** name, week N / duration, pace this week, and the plan workouts with days since last done.
- **Per exercise:** the target as it is now compared with at plan start (e.g. "80 → 85 kg").
- **Actions:**
  - *Vie tekstinä*: export with current targets
  - *Luo seuraava ohjelma*: open §4 with this plan as context
  - *Lopeta ohjelma*: archive it
- **Arkisto:** each past plan with its dates, sessions done, overall progress %/month during the plan (the existing progress algorithm limited to that date window), and its fastest and most lagging exercise. Archived plans can be exported as text.

When `Kesto` is reached, the plan page and the Tänään card show "Ohjelma on päättynyt — luo seuraava?". The plan stays usable until it's replaced or ended.

## 11. API

```
GET    /api/plans/active            → { plan | null, nextUp: [{ key, name, lastDoneAt, daysSince }] }
GET    /api/plans                   → archived list with summary stats
POST   /api/plans/parse             { text } → { plan, errors, matches }      (no writes)
POST   /api/plans                   { text, mappings } → activates; archives previous
POST   /api/plans/:id/archive
GET    /api/plans/:id/export        → text/plain in §3 format
POST   /api/plans/:id/start         { workoutKey } → creates planned Workout, returns it
GET    /api/plans/prompt            → { prompt }                               (for "Kopioi AI:lle")
POST   /api/ai/generate-plan        → { text }                                 (quota-counted)
```

Target adaptation runs inside the existing `PATCH /workouts/:id` on the planned → done transition, next to `computeNewRecords`, and its result is returned as `targetChanges`.

## 12. How this fits with existing features

- **Manual planning** (*Suunnittele treeni*) and **pikavalinnat** stay as they are, for off-plan workouts.
- **The in-progress marker** stays per device (localStorage) and keeps working unchanged, because starting from the plan creates a normal planned workout. Workouts are only done on the phone, so server-side tracking isn't needed.
- **Kehitys** needs no changes in v1. Plan-period markers on the charts can come later.
- **Calendar** shows plan workouts like any other workout.
- **Data export** (`/api/export`) adds `plans` and `exerciseAliases`.

## 13. Build order

1. **Format and import:** the shared parser with unit tests, the `Plan` and `ExerciseAlias` models, the parse/import endpoints, the import preview with exercise matching, and a read-only active-plan view.
2. **Rotation and targets:** the "Seuraavaksi" card, starting a workout from the plan, targets and last results on the workout screen, and optional exercises.
3. **Adaptive targets:** evaluation on finish, the change banner, and `targetHistory`.
4. **AI and archive:** the prompt builder, "Kopioi AI:lle", in-app generation, text export, and archive summaries.

Each step is usable on its own. Step 1 alone already lets you paste an AI plan and see it in the app.

## 14. Decisions (2026-11-15)

1. **Weight step:** set per exercise by the user (`ExerciseSetting.weightStepKg`, §6), with the default table as a fallback.
2. **Deload:** −5 %, rounded to the step, at least one step. Lack of progress or a regression is a separate "Jumissa" flag (§9).
3. **Rotation:** same-name workouts count, including manually created ones (§7).
4. **Bodyweight exercises:** maintenance, with fixed targets and no stuck flag (§9). This is to be revisited after using it.
5. **In-progress workout:** stays per device; there's no server tracking.

6. **Kehitys page:** reps-only exercises are left out of the highlights and the overall %. They still appear in the list, labelled as maintenance.
7. **Stuck thresholds:** 4 sessions without progress and −1 %/month are kept for now and will be tuned after real use.
