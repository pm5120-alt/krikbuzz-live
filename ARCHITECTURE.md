# Krikbuzz Live architecture

A single Node process serves the React bundle, Express routes and WebSocket hub. A PostgreSQL session lock elects the simulator. Each cycle replays the same seeded T20, with a new cycle number and a continuously increasing delivery sequence.

```mermaid
flowchart TD
  UI[React client] -->|HTTP snapshot, auth, questions and picks| API[Express]
  API --> DB[(PostgreSQL or local PGlite)]
  UI -->|last seen seq| WS[WebSocket hub]
  WS -->|ordered replay then live events| UI
  SIM[Simulator leader] -->|ball and settlement in one statement| DB
  SIM -->|after commit| WS
  WS <-->|optional Redis pub/sub| Peer[Second hub]
  API -->|fact selection and moderation| AI[Gemini]
  SIM -.->|async commentary and highlights| AI
  SIM -.->|wicket| Push[Browser push service]
  Push --> SW[Service worker]
  SW --> UI
```

## Data model

| Table | Identity | Contents |
| --- | --- | --- |
| users | id and unique email | bcrypt password hash, display name and role |
| balls | match_id, seq | cycle, innings, over, JSON delivery and creation time |
| predictions | user_id, match_id, cycle, innings, over | bucket and nullable points. Null means pending. |
| chat_messages | id | match, author, body and time |
| ai_lines | script position | accepted commentary for repeated demo deliveries |
| recap_choices | exact highlight options | Validated model selections shared by identical demo innings |
| recaps | final ball seq | innings totals and three highlights |
| wicket_keys, wicket_subscriptions | singleton, endpoint | private signing material and browser subscriptions. Restrict database access and backups. |

The only match is `demo`. PostgreSQL is authoritative. In-memory history holds the current cycle. The browser persists the last scorecard for offline use. The retained log grows with time. A production feed should partition history by match and archive completed fixtures with a replay policy.

## Request paths

- Public reads use `GET /api/health`, `GET /api/matches` and `GET /api/matches/demo/balls?since=42`. The last route returns all stored balls strictly after the supplied sequence in ascending order. The snapshot route also includes chat, standings and the latest recap.
- `POST /api/auth/signup` and `POST /api/auth/login` issue a seven-day token. Signup accepts ordinary fans only. Protected actions verify the bearer token and reload the role. Only admins can POST to `/api/matches/demo/simulate`.
- Under `/api/matches/demo`, POST to `predictions`, `chat` or `ask`. GET `leaderboard` for settled totals. The server validates the requested next over and rejects picks once its first ball exists. The primary key rejects duplicates across devices. Exact, adjacent and distant buckets score 10, 3 and 0 respectively. The insert and settlement of a delivery share one SQL statement.
- The browser connects to `/ws?matchId=demo&since=42`. The hub registers the client before capturing its replay boundary. Live events queue during replay. Recent gaps use current history. Older ones read ordered pages of 256 records. A per-socket high-water mark drops overlap before the queue drains. The client closes and resynchronizes on a sequence gap. Long gaps of 1,000 or more deliveries cause the UI to refresh the current match snapshot. Explicit socket replay remains available for older history.
- Overs count six legal deliveries. Wides and no-balls add runs without consuming a legal ball. Run-outs count against the batting side and carry no bowler credit. Shared scoring code in `cricket.ts` drives both server and client.

## AI boundaries

The scorecard is calculated from recorded deliveries. The question handler builds a dictionary of facts for both innings. Every turn goes to the model with the last four exchanges and fresh match facts. Gemini writes conversational prose and selects up to three fact keys. The server checks each key, filters digits and common English number words from prose, and appends the corresponding scorecard statements. Invalid keys fail validation. If providers are unavailable, a limited scorecard lookup remains available and other messages report the outage. Valid keys can still be irrelevant and prose may contain unsupported statements, especially across languages.

Commentary runs outside the delivery transaction. The server batches upcoming scripted deliveries, checks names, outcomes and unsupported details and stores accepted lines. A factual template covers latency and rejected output. The repeating script makes caching useful. A real, unpredictable feed would generate after each event and send a later commentary update. The recap starts with three deterministic highlights and Gemini can reselect three verified statements. Chat uses an immediate local block list, a sliding five-per-ten-second limit and a model classification. The local filter still operates if providers fail.

## Scaling and failure recovery

The public demo runs one instance. To try multiple replicas, provision shared PostgreSQL, JWT secret and Redis, set the same `REDIS_URL` on both and start on separate ports. The leader publishes committed events. Instance IDs suppress echoes. Peers can recover delivery state from the database. Redis pub/sub is transient. Chat and question limits are currently process-local, so a multi-instance production rollout should centralize those counters. A database disconnect exits the server so the process manager can restart it and reacquire leadership.

At 100,000 spectators, socket memory, network egress and reconnect bursts are likely constraints. Measure event-loop lag, queued bytes, sequence gaps and end-to-end latency before adding fan-out workers. Use a load balancer, partition by match, cache common replay pages and move slow consumers to resumable replay. Bound AI concurrency separately. A 50-client test establishes a baseline for this demo only.

## Reproduce the benchmark

The runner takes seven clock samples and uses the minimum round-trip sample to estimate clock offset. After synchronizing 50 clients it measures live delivery, disconnects ten, then requires ordered replay and resumed live traffic. It checks every received sequence and requires a maximum measured live delay under one second. The timestamp is the server broadcast time. Network asymmetry and reconnect timing affect this estimate. See [live benchmark runs](https://github.com/pm5120-alt/krikbuzz-live/actions/workflows/live.yml).
