# Krikbuzz Live

[Open the match](https://krikbuzz-live-fbou.onrender.com/) · [Architecture](ARCHITECTURE.md) · [CI](https://github.com/pm5120-alt/krikbuzz-live/actions)

Follow Mumbai Tides and Delhi Kites through a looping simulated T20. Each delivery changes the score, closes or settles predictions, and reaches fans over a WebSocket. Ask a question about the innings or go offline and reopen the last scorecard.

## Try it in two minutes

1. Open the demo in two tabs. Compare the over strip and the newest ball. Expand **Scorecard** to see batting and bowling figures.
2. Choose **Sign in → Try the shared fan account**. The public demo fan is `fan@krikbuzz.example` with password `OpenFan2026`. Create a separate fan account for independent picks and chat limits. Shared picks can already be locked.
3. Choose **Predict** and pick a bucket before the over starts. Check **Leaderboard** after the over finishes. Exact picks earn 10 points, adjacent picks earn 3.
4. In **Ask**, try “wassup”, “Who is the top scorer?”, “How many balls have they faced?” and “Who will win?”. The last question should be refused. Try **Chat** with a second fan.
5. After the first online load, go offline, reload, and open the scorecard. Reconnect and compare the feed with the other tab. Browser support and permission are required for voice input and wicket alerts.

## Run locally

Use Node 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. The default database is PGlite in `./data`. Local schema creation and fan seeding run at startup. Rebuild after client edits.

Copy [.env.example](.env.example) to `.env` for configuration. Keep secrets out of Git.

| Variable | Purpose |
| --- | --- |
| `PORT`, `DATA_DIR` | HTTP port and local database directory |
| `DATABASE_URL` | For PostgreSQL, provision schema `krik` once with USAGE and CREATE on that schema for the app role. Use a direct or session-pooled connection for the advisory lock. |
| `JWT_SECRET` | Long random signing secret, shared across replicas. Local sessions expire on restart if omitted. Render requires this and the database URL. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed a new private admin login on startup. Use a fresh address. Existing users keep their current role and password. |
| `GEMINI_API_KEY` | Enables Gemini commentary, Q&A, recap selection and moderation. Configure on the server only. |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Defaults are `gemini-helium` and `gemini-3.5-flash-lite`. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Optional extra provider after Gemini |
| `REDIS_URL` | Optional pub/sub for servers sharing the same PostgreSQL database |

## Checks

| Command | What it exercises |
| --- | --- |
| `npm run check` and `npm test` | TypeScript, scoring rules, replay, moderation limits and mocked model responses |
| `npm run loop` | A complete cycle, persisted scoring and highlights, restart and opening ball of the next cycle |
| `npm run contract` | Requires a running local server. Creates a fan, posts chat and picks, tests role enforcement, replay and Q&A. Can advance the local match with configured admin credentials. |
| `npm run loadtest` | 50 WebSocket clients, 10 forced disconnects, ordered replay and delivery latency. Reports retries, p50, p95 and maximum. |
| `npm run ui` | Headless Chrome, mobile keyboard navigation, desktop, offline reload and recovery. Requires Google Chrome installed. |

The last three commands default to localhost. Use an isolated local database for contract checks. To measure the public deployment in PowerShell use the following commands.

```powershell
$env:BASE_URL = "https://krikbuzz-live-fbou.onrender.com"
npm run loadtest
```

## Feature status and AI usage log

- **Live** — fan and admin roles, persistent delivery log, replay, predictions, standings, moderated chat, Ask, innings highlights and a responsive scorecard. The simulator schedules a ball every 2.5 seconds while the service runs.
- **Browser features** — the service worker caches the app shell and local storage retains the latest scorecard. Speech recognition uses the browser's English (India) dictation. Opt-in Web Push uses browser subscriptions and server-generated VAPID keys. Permission and platform support affect delivery.
- **Development** — Claude supplied a commentary patch. Codex helped integrate it, implement conversation and fallback handling, test replay, and prepare documentation. The project uses generated code and original AI-generated cricket illustrations for each innings. The interactive over chart uses recorded deliveries only. Review the implementation and test evidence before the walkthrough.
- **Runtime** — Gemini writes short lines from delivery fields in advance. The server rejects unsupported claims using delivery checks, caches accepted lines, and shows a factual template while a line is unavailable. Gemini selects three highlights from computed options and handles every Ask turn with live context, returning conversational prose and server-owned fact keys. Scorecard lookup runs locally only if providers are unavailable. The last four exchanges are sent for context.
- **Failure modes** — AI can choose the wrong fact or misclassify chat. A local abuse filter runs first and remains active during outages. With no model keys, templates, basic statistics, local moderation and default highlights remain available. The demo uses one Render instance. The [two-server integration check](https://github.com/pm5120-alt/krikbuzz-live/actions/runs/50788444407) exercises Redis fan-out in CI. Real device notification delivery depends on browser permissions.
- **Hosting** — the free service can sleep while idle. Allow for startup on the first visit. Scores come from a seeded simulation and repeat each cycle. The app uses no external sports feed.


## Measured delivery

On 21 December 2026, the [production benchmark](https://github.com/pm5120-alt/krikbuzz-live/actions/runs/50787300647) recorded 380 live samples for 50 connected clients. Median delay was 125 ms, p95 was 131 ms and maximum was 382 ms. Ten reconnecting clients received 20 replayed deliveries in order. There were zero connection retries in that run. Earlier attempts from a different network had TLS and connection timeouts. These measurements describe specific runs.


## Mobile and recovery checks

Run `node --import tsx tests/mobile.ts` with Chrome installed and a running app. It uses a temporary Pixel 7 Chrome profile. It tests transcript handling, denied permission, service worker push events, offline scorecard loading and recovery after two simulated HTTP 503 responses.

- Set `TEST_SPEECH_WAV` to a WAV file saying “Who is the top scorer?” for native recognition with synthetic microphone input. Chrome may use its online speech service. The transcript is editable before sending.
- Set `TEST_REAL_PUSH=1` against a disposable loopback server or this repository’s deployed demo. The test waits for an actual simulator wicket through Web Push and unsubscribes. Existing user profiles are never used.
- The first visit may wait for Render Free to wake. Later visits load the cached shell immediately and revalidate assets in the background. The last saved score is labelled until a live connection returns.
- Duplicate in-flight AI calls share work. A provider returning HTTP 429 enters an increasing cooldown that respects Retry-After. A fallback provider can serve requests. The server reuses verified recap selections for identical innings, caches moderation decisions briefly and backs off failed commentary batches. These controls operate within the account quota.
