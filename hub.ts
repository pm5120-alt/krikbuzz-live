import { WebSocketServer, WebSocket } from "ws";
import { setTimeout as pause } from "node:timers/promises";
import type { Server } from "node:http";
import { query, lock } from "./db";
import {
  script,
  line,
  grounded,
  total,
  score,
  upcoming,
  type Ball,
} from "./cricket";
import { model, enabled } from "./ai";
import { notifyWicket } from "./push";
import { Redis } from "ioredis";
import { randomUUID } from "node:crypto";
const instance = randomUUID();
let bus: Redis | undefined;
const plan = script();
const lines = new Map<number, string>();
const attempts = new Map<number, number>();
export let history: Ball[] = [];
let leader = false,
  busy = false,
  warming = false;
export const latest = () => history.at(-1)!;
export const next = () => upcoming(latest(), latest().cycle);
export const board = (cycle = latest().cycle) =>
  query(
    "select u.id,u.name,sum(p.points)::int as points,count(*)::int as played from predictions p join users u on u.id=p.user_id where cycle=$1 and points is not null group by u.id order by points desc,u.id limit 100",
    [cycle],
  );
export async function replay(since: number) {
  return (
    await query("select delivery from balls where seq>$1 order by seq", [since])
  ).map((r) => r.delivery as Ball);
}
export function stream(since: number, send: (raw: string) => void) {
  let queue: Ball[] | null = [];
  function emit(b: Ball, raw?: string) {
    if (b.seq <= since) return;
    // Replayed and queued balls should update scores without celebrations.
    send(raw ?? JSON.stringify({ ...b, replay: true }));
    since = b.seq;
  }
  return {
    replayOne: (b: Ball) => emit(b),
    live(b: Ball, raw: string) {
      if (queue) queue.push(b);
      else emit(b, raw);
    },
    flush(rows: Ball[]) {
      rows.forEach((b) => emit(b));
      queue?.forEach((b) => emit(b));
      queue = null;
    },
  };
}
const peers = new Map<WebSocket, ReturnType<typeof stream>>();
// Yield between pages so a long reconnect cannot monopolize the database.
async function catchUp(
  ws: WebSocket,
  s: ReturnType<typeof stream>,
  since: number,
  end: number,
) {
  // Most mobile reconnects can be served entirely from this cycle.
  if (history.length && since >= history[0].seq - 1) {
    s.flush(history.filter((b) => b.seq > since && b.seq <= end));
    return;
  }
  while (since < end && ws.readyState === WebSocket.OPEN) {
    const page = await query(
      "select delivery from balls where match_id='demo' and seq>$1 and seq<=$2 order by seq limit 256",
      [since, end],
    );
    if (!page.length) break;
    for (const { delivery } of page) {
      s.replayOne(delivery);
      since = delivery.seq;
    }
    const deadline = Date.now() + 10000;
    while (ws.bufferedAmount > 512000 && ws.readyState === WebSocket.OPEN) {
      if (Date.now() > deadline) return ws.terminate();
      await pause(20);
    }
  }
  s.flush([]);
}
function send(ws: WebSocket, raw: string) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > 4_000_000) return ws.terminate();
  ws.send(raw);
}
export function publish(event: any) {
  broadcast(event);
  if (bus)
    void bus
      .publish("krikbuzz:demo", JSON.stringify({ instance, event }))
      .catch(() => console.warn("Redis publish failed"));
}
function broadcast(event: any) {
  const raw = JSON.stringify(event);
  for (const [ws, s] of peers)
    if (event.type === "ball") s.live(event, raw);
    else send(ws, raw);
}
export function attach(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 2048 });
  const pending = new Set<WebSocket>();
  wss.on("connection", (ws, req) => {
    const p = new URL(req.url!, "http://localhost").searchParams;
    const since = Number(p.get("since") ?? latest().seq);
    if (
      p.get("matchId") !== "demo" ||
      !Number.isSafeInteger(since) ||
      since < 0 ||
      since > 2147483647
    )
      return ws.close(1008);
    const s = stream(since, (raw) => send(ws, raw));
    peers.set(ws, s);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      peers.delete(ws);
      pending.delete(ws);
    });
    ws.on("pong", () => pending.delete(ws));
    if (since < latest().seq)
      catchUp(ws, s, since, latest().seq).catch(() => ws.terminate());
    else s.flush([]);
  });
  setInterval(() => {
    for (const ws of peers.keys()) {
      if (pending.has(ws)) ws.terminate();
      else {
        pending.add(ws);
        ws.ping();
      }
    }
  }, 20000).unref();
}
async function restore() {
  history = (
    await query(
      "select delivery from balls where cycle=(select cycle from balls order by seq desc limit 1) order by seq",
    )
  ).map((r) => r.delivery);
}
export async function tick() {
  if (busy) return false;
  busy = true;
  try {
    if (!leader) {
      leader = await lock();
      const before = latest()?.seq ?? 0;
      await restore();
      for (const b of history) if (b.seq > before) broadcast(b);
      if (!leader) return false;
    }
    const seq = (latest()?.seq ?? 0) + 1;
    const pos = (seq - 1) % plan.length;
    const d = plan[pos],
      cycle = 1 + Math.floor((seq - 1) / plan.length);
    const end = plan[pos + 1]?.innings !== d.innings;
    const finish = end || plan[pos + 1]?.over !== d.over;
    const ball: Ball = {
      ...d,
      cycle,
      seq,
      type: "ball",
      matchId: "demo",
      commentary: lines.get(pos) ?? line(d),
      sentAt: Date.now(),
    };
    const runs =
      total(d) +
      (pos
        ? history
            .filter((b) => b.innings === d.innings && b.over === d.over)
            .reduce((n, b) => n + total(b), 0)
        : 0);
    const bucket = runs <= 5 ? "0-5" : runs <= 10 ? "6-10" : "11+";
    // Insert and settle together so a crash cannot separate the two operations.
    await query(
      `with saved as (insert into balls(seq,cycle,innings,over_no,delivery) values ($1,$2,$3,$4,$5) returning seq)
update predictions set points=case when bucket=$6 then 10 when bucket='6-10' or $6='6-10' then 3 else 0 end
where cycle=$2 and innings=$3 and over_no=$4 and points is null and $7::boolean`,
      [seq, cycle, d.innings, d.over, JSON.stringify(ball), bucket, finish],
    );
    if (!pos) history = [];
    history.push(ball);
    ball.sentAt = Date.now();
    publish(ball);
    if (ball.wicket)
      void notifyWicket(ball).catch(() =>
        console.warn("Alert queue unavailable"),
      );
    if (end)
      void recap(history.filter((b) => b.innings === d.innings)).catch(() =>
        console.warn("Recap unavailable"),
      );
    if (finish || !pos)
      publish({ type: "leaderboard", leaderboard: await board() });
    return true;
  } finally {
    busy = false;
  }
}
async function recap(balls: Ball[]) {
  const last = balls.at(-1)!;
  const sc = score(balls);
  const [name, bat] = Object.entries(sc.bat).sort(
    (a, b) => b[1].runs - a[1].runs,
  )[0];
  const [bowler, figures] = Object.entries(sc.bowl).sort(
    (a, b) => b[1].wickets - a[1].wickets,
  )[0];
  const options = [
    name + " led the batting with " + bat.runs + " off " + bat.balls + ".",
    bowler + " finished with " + figures.wickets + " for " + figures.runs + ".",
    sc.fours + " fours and " + sc.sixes + " sixes.",
    "Run rate of " + sc.rate + ".",
    "The final over produced " +
      balls
        .filter((b) => b.over === last.over)
        .reduce((n, b) => n + total(b), 0) +
      " runs.",
  ];
  const body = {
    type: "summary",
    seq: last.seq,
    cycle: last.cycle,
    innings: last.innings,
    runs: sc.runs,
    wickets: sc.wickets,
    highlights: options.slice(0, 3),
  };
  async function save() {
    await query(
      "insert into recaps values($1,$2) on conflict(seq) do update set body=excluded.body",
      [last.seq, JSON.stringify(body)],
    );
    publish(body);
  }
  await save();
  if (!enabled) return;
  // Only reuse a successful selection for the exact same verified options.
  const cacheKey = JSON.stringify(options);
  const cached = await query(
    "select choices from recap_choices where options=$1",
    [cacheKey],
  );
  const result =
    cached[0]?.choices ??
    (await model(
      "Curate the three most interesting distinct highlights for this cricket innings. Return only a JSON array of three zero-based option indices.",
      { options },
      8000,
      true,
    ));
  let chosen;
  try {
    chosen = JSON.parse(result);
  } catch {
    return;
  }
  if (
    Array.isArray(chosen) &&
    chosen.length === 3 &&
    new Set(chosen).size === 3 &&
    chosen.every((i) => Number.isInteger(i) && options[i])
  ) {
    if (!cached.length)
      await query(
        "insert into recap_choices values($1,$2) on conflict do nothing",
        [cacheKey, JSON.stringify(chosen)],
      );
    body.highlights = chosen.map((i) => options[i]);
    await save();
  }
}
let nextWarm = 0;
let emptyBatches = 0;
export async function warm() {
  if (
    !enabled ||
    !leader ||
    warming ||
    Date.now() < nextWarm ||
    lines.size === plan.length
  )
    return;
  warming = true;
  try {
    const before = lines.size;
    await warmCommentary();
    emptyBatches = lines.size > before ? 0 : Math.min(6, emptyBatches + 1);
    nextWarm = Date.now() + Math.min(1800000, 30000 * (2 ** emptyBatches - 1));
  } finally {
    warming = false;
  }
}
async function warmCommentary() {
  // The demo repeats one script, so each position needs writing only once.
  const from = latest().seq % plan.length;
  if (
    lines.size < plan.length &&
    attempts.size &&
    [...attempts.values()].every((n) => n >= 2)
  )
    attempts.clear();
  const batch = plan
    .map((_, n) => (from + n) % plan.length)
    .filter((i) => !lines.has(i) && (attempts.get(i) ?? 0) < 2)
    .slice(0, 16);
  if (!batch.length) return;
  const answer = await model(
    "Write one short, lively line of cricket commentary for each delivery, using only its fields. Use the striker and bowler full names. Always state the result explicitly: dot ball, single, two, three, SIX, FOUR, OUT bowled, OUT run out, wide, no-ball, bye or leg bye when it applies. Never mention scores, totals, other players, shot types or field positions. Return ONLY a JSON array of strings in input order.",
    batch.map((i) => plan[i]),
    20000,
    true,
  );
  let written: unknown;
  try {
    written = JSON.parse(answer.replace(/^```(json)?|```$/g, "").trim());
  } catch {
    return;
  }
  if (!Array.isArray(written) || written.length !== batch.length) return;
  for (const [j, i] of batch.entries()) {
    attempts.set(i, (attempts.get(i) ?? 0) + 1);
    const body = written[j];
    if (!grounded(plan[i], body)) continue;
    await query(
      "insert into ai_lines values($1,$2) on conflict(position) do update set body=excluded.body",
      [i, body],
    );
    lines.set(i, body);
    attempts.delete(i);
    const b = history.find((ball) => (ball.seq - 1) % plan.length === i);
    if (b) {
      await query("update balls set delivery=$1 where seq=$2", [
        JSON.stringify({ ...b, commentary: body }),
        b.seq,
      ]);
      b.commentary = body;
      publish({ type: "commentary", seq: b.seq, commentary: body });
    }
  }
}
export async function start() {
  for (const row of await query("select * from ai_lines"))
    if (plan[row.position] && grounded(plan[row.position], row.body))
      lines.set(row.position, row.body);
  if (process.env.REDIS_URL) {
    bus = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 });
    const sub = bus.duplicate();
    for (const connection of [bus, sub])
      connection.on("error", () => console.warn("Redis unavailable"));
    sub.on("message", (_, raw) => {
      const message = JSON.parse(raw);
      if (message.instance === instance) return;
      const event = message.event;
      if (event.type === "ball") {
        if (leader || busy || event.seq !== (latest()?.seq ?? 0) + 1) return;
        if (latest()?.cycle !== event.cycle) history = [];
        history.push(event);
      }
      broadcast(event);
    });
    await sub.subscribe("krikbuzz:demo");
  }
  await restore();
  if (!history.length) await tick();
  setInterval(() => tick().catch(() => console.error("Delivery failed")), 2500);
  void warm().catch(() => {});
  setInterval(() => warm().catch(() => {}), 30000);
}
