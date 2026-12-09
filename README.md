<p align="center">
  <img src="docs/media/banner.png" alt="Plateful, an AI nutrition coach for iOS and Android built with Expo and Supabase" width="100%">
</p>

<h1 align="center">Plateful</h1>
<p align="center"><b>An AI nutrition coach for iOS and Android: photo meal scans you can correct, a coach that knows your day, plans, trends and reminders</b></p>

<p align="center">
  <a href="https://github.com/mubarizarshad6/expo-ai-nutrition-coach/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mubarizarshad6/expo-ai-nutrition-coach/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white">
  <img alt="React Native, TypeScript" src="https://img.shields.io/badge/React%20Native-TypeScript%20strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-RLS%20%2B%20Edge%20Functions-3FCF8E?logo=supabase&logoColor=white">
  <img alt="RevenueCat" src="https://img.shields.io/badge/RevenueCat-StoreKit%202%20%2B%20Play%20Billing-F25A5A">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

Point the camera at a plate and Plateful estimates every food on it: portions, calories, protein, carbs and fat, with how sure it is. It then asks about what a photo can't show, like the mayo under the bun or whether the fries were shared, and lets you fix any portion before you log.

A **coach** answers from your real numbers for the day and streams its reply word by word. There are also:

- a **7-day meal plan** with one shopping list;
- a smoothed **weight trend**;
- barcode logging through **Open Food Facts**;
- meal and weigh-in **reminders**;
- a **RevenueCat** subscription with a paywall that shows the real price first.

The AI runs in **Supabase Edge Functions**, so the model key never ships in the app. A Postgres function enforces daily limits, so editing the app can't get around them.

It runs in **demo mode with zero setup**: `npm start` gives a full sample month, a scripted coach and the whole Pro flow, with no accounts.

> This is a public sample project by Mubariz Arshad, written to show how I build AI-powered mobile apps end to end. It is not client work. Demo data is invented, and food photos are public domain (see [assets/demo/CREDITS.md](assets/demo/CREDITS.md)).

## See it in action

<table>
  <tr>
    <td width="40%" align="center"><img src="docs/media/demo.gif" alt="Scanning a burger, answering what the photo missed, logging it, then asking the coach for dinner" width="320"></td>
    <td>

**Dinner, honestly logged**

1. The day so far: 620 kcal left, protein behind.
2. Photograph dinner. Plateful reads the plate and shows calories, where they come from and how sure it is.
3. Answer what the photo missed ("the fries were shared"), and the portions update.
4. Log it. Today shows the day went over, and the coach puts that in perspective.
5. Ask the coach for dinner ideas. It sees you're over and suggests something light instead of a full meal.

<sub>Recorded from the web build at iPhone size, in demo mode with the clock fixed at 6:40 PM.</sub>

</td>
  </tr>
</table>

<p align="center">
  <img src="docs/media/screens-1.png" alt="Today with calories left and macros, the meal camera, the nutrition estimate for a burger, and Today after logging it" width="100%">
</p>

<p align="center">
  <img src="docs/media/screens-2.png" alt="The coach with meal ideas, weight trend and weekly calories, a 7-day meal plan, and the Pro paywall" width="100%">
</p>

<p align="center">
  <img src="docs/media/screens-3.png" alt="Welcome screen, daily targets, a barcode result, and the shopping list" width="100%">
</p>

## What it shows

**AI that is useful and honest**
- **Photo and text logging** through the `analyze-meal` Edge Function, using Anthropic or any OpenAI-compatible vision model.
- **Structured output, validated twice.** The model's JSON is checked with Zod in the function. A malformed answer gets one repair attempt, showing the model its own errors. The app validates again before anything can be logged.
- **Numbers that add up.** If an item's calories disagree with its macros by more than 20%, the macros win.
- **Uncertainty in the open.** The estimate shows a confidence level. Items marked "check portion" have portion steppers. Up to three questions cover what a camera can't see: sauces, oil, a shared plate.
- **A streaming coach.** The `coach` function streams Server-Sent Events. The app reads them with `expo/fetch` streams and shows each word as it arrives, with a stop button.
  - Meal ideas arrive as a trailing JSON block.
  - A splitter holds back partial tags across network chunks, so markup never leaks into the chat. It is unit tested with tags split at every position.
- **Context, not a chatbot.** Each message carries today's targets, totals and meals, so "what should I have for dinner?" gets an answer that fits.
  - Meal names are treated as data in the prompt, not instructions.
- **Guardrails in every prompt:**
  - no diagnosis;
  - no calorie advice below safe floors;
  - a supportive response, with no numbers, to signs of disordered eating;
  - "not medical advice" in the app.
- **A safe 7-day planner.** `meal-plan` rejects unsafe targets and retries once if a day misses the calorie target by more than 15%. It merges the week into one aisle-sorted shopping list.

**Backend security on Supabase** (`supabase/`)
- **Row Level Security on every table and the photo bucket.** Each person reads and writes only their own rows, and only their own `<user id>/` folder.
- **Server-side daily quotas.** `consume_ai_quota()` spends one unit atomically and refuses at the limit without spending. If the model fails, the unit is refunded. Entitlements are written only by the RevenueCat webhook, so nobody can grant themselves Pro.
- **Offline-first sync with last-writer-wins.** Logging works without signal through an outbox that keeps only the latest change per row. A Postgres trigger ignores any upsert older than the stored row, so replays never go backwards. Deletes are tombstones, so other devices drop the meal too.
- **Account deletion** (App Store guideline 5.1.1(v)). `delete_my_account()` removes the user, and by cascade every row and photo.
- **Sign in with Apple and Google.** Both are native, handing an ID token to `signInWithIdToken`.

**Nutrition rules that are easy to get wrong** (`src/domain`)
- **Targets.** Calorie targets use Mifflin-St Jeor energy and activity factors. Protein is set from body weight first.
- **Safety limits:**
  - weight loss is capped at 1% of body weight a week;
  - calories never go below 1,200 (female) or 1,500 (male);
  - onboarding shows unsafe paces as unavailable, not as a warning;
  - onboarding accepts adults only.
- **A weight trend instead of daily noise.** An exponentially smoothed trend (alpha 0.1) treats a gap between weigh-ins as several days of smoothing. The weekly rate comes from the trend line.
- **Streaks** stay alive until the day is over.
- **Portion edits** rescale every macro.

**Payments that pass review** (`src/services/billing.ts`, `supabase/functions/revenuecat-webhook`)
- **RevenueCat** handles StoreKit 2 and Play Billing: yearly with a trial, and monthly.
- **The paywall shows the charged amount as the biggest price.** The monthly equivalent is secondary text, and the trial terms state when billing starts and how to cancel. Restore and terms are on the screen.
- **The webhook** applies events only when they are newer than the stored one, because RevenueCat can deliver late or out of order.

**A design system built for this app, not a template** ([docs/DESIGN.md](docs/DESIGN.md))
- **Grounded in the subject.** Colors come from produce: aubergine ink, then beet, saffron and olive for protein, carbs and fat.
- **Type with a job each.** Libre Franklin, the face of the US Nutrition Facts label, is used for data. Newsreader is used only for the coach's voice.
- **Layered surfaces:** white cards on a warm linen ground, and one dark aubergine hero card on Today that holds the day's numbers.
- **The scan result** shows calories, a stacked bar of where they come from, each macro as a share of the day, and a confidence meter, so it is honest that it is an estimate.
- **Motion:**
  - One orchestrated moment: a light sweeps the photo while the steps tick off.
  - The calorie number counts to its new value.
  - Everything else moves only in answer to a touch, and reduced motion turns it all off.
- **Every state is designed:**
  - loading, empty (the next meal is an invitation to log);
  - errors that say what to do (out of free scans, no food in the photo, offline);
  - camera permission denied;
  - a product not found in the barcode database.
- **Accessibility:** screen-reader labels and live regions, roles for tabs, radios and checkboxes, and text contrast checked.
  - Saffron text uses a darker shade at 5.6:1.

## Tests

`npm test` runs these with Jest:

| Suite | Where | What it covers |
| --- | --- | --- |
| Domain, 18 tests | `src/domain` | Targets and safe floors, rate caps, portion scaling, the scan contract and calorie reconciliation, streaks, weight trend, shopping list, quotas |
| Services and UI, 23 tests | `src/services`, `src/ui` | SSE parsing across chunks, Open Food Facts parsing, sync row mapping, outbox de-duplication, the scan session end to end, quota stop, demo coach answers. Also the label panel, plate bar, portion stepper and water glasses, rendered with React Native Testing Library |
| Database, 15 tests | `supabase/tests` | The real migration on **PGlite**, Postgres in WebAssembly with no Docker. Covers RLS for every table and the photo bucket, check constraints, last-writer-wins, quotas (free, Pro, expired, refund, anonymous), out-of-order webhook events and account deletion |

Two more suites run separately:

- **Edge Functions, 23 tests** (`deno test`, in `supabase/functions`):
  - validation and the repair retry;
  - quota refund when the model fails or there is no food;
  - SSE streaming with meal ideas, and the tag splitter;
  - the prompt treating meal names as data;
  - plan retries;
  - provider request shapes for Anthropic and OpenAI-compatible APIs;
  - webhook auth.
- **End to end, 4 flows** (Playwright, `e2e/day.spec.ts`), on the web build at iPhone size:
  - onboarding with an unsafe pace disabled;
  - scan, answer the questions, log, and check the exact totals;
  - the streamed coach reply and logging one of its ideas;
  - barcode, weigh-in, plan, shopping list and paywall.

  These flows also capture the README screenshots.

CI runs all of it on every push.

## Run it

```bash
npm install
npm start            # Expo dev server. Press i, a or w. Demo mode, no setup needed.
npm run check        # typecheck, lint and Jest (domain, UI, database)
npm run test:functions
npm run web:build && npm run e2e
```

**With a real backend:**

1. `npx supabase start` (or create a hosted project), then `npx supabase db push`.
2. Copy `supabase/functions/.env.example` to `.env`, add your model key, and run `npx supabase secrets set --env-file supabase/functions/.env`.
3. Deploy the functions with `npx supabase functions deploy`.
4. Copy `.env.example` to `.env` and fill in the Supabase URL and publishable key. Optionally add RevenueCat and Google sign-in ids.
5. Build a development client with `eas build --profile development`. The camera, sign-in and purchases need native modules.

## Project layout

```
src/
  app/            Expo Router screens: (tabs) Today, Progress, Plan, Coach, plus scan, review, barcode,
                  describe, meal/[id], weigh-in, paywall, settings, sign-in, onboarding
  domain/         Pure rules: targets, nutrition math, schemas, trend, streaks, shopping list, quotas
  data/           Zustand store with persisted outbox, demo month, demo plan
  services/       AI clients (demo and Supabase), scan session, sync, billing, auth, reminders, foods
  ui/             Design system: type, press feedback, label panel, plate bar, charts, item rows
  theme/          Tokens: color, type scale, spacing, radii
supabase/
  migrations/     Schema, RLS, quotas, entitlements, account deletion, photo bucket
  functions/      analyze-meal, coach (SSE), meal-plan, revenuecat-webhook, shared providers
  tests/          PGlite database tests
e2e/              Playwright end-to-end flows
scripts/          Web server, demo recorder, README image builder
```

## License

MIT. See [LICENSE](LICENSE).
