import WebSocket from "ws";
import assert from "node:assert/strict";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const deadline = setTimeout(() => {
  console.error("Load test timeout");
  process.exit(1);
}, 90000);
deadline.unref();
const samples: number[] = [];
let offset = 0,
  best = Infinity;
for (let i = 0; i < 7; i++) {
  const t = Date.now(),
    { now } = await (await fetch(base + "/api/time")).json(),
    end = Date.now();
  if (end - t < best) {
    best = end - t;
    offset = now - (t + end) / 2;
  }
}
const seq = async () =>
  (await (await fetch(base + "/api/matches")).json()).matches[0].seq;
const start = await seq();
const clients = Array.from({ length: 50 }, () => ({
  last: start,
  open: false,
  ws: null as WebSocket | null,
}));
let measuring = false,
  replayed = 0,
  cut = 0;
function connect(c: (typeof clients)[number]) {
  const ws = (c.ws = new WebSocket(
    base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + c.last,
  ));
  ws.on("open", () => (c.open = true));
  ws.on("message", (raw) => {
    const b = JSON.parse(raw.toString());
    if (b.type !== "ball") return;
    assert.equal(b.seq, ++c.last, "gap or duplicate");
    if (measuring && b.seq > cut) samples.push(Date.now() + offset - b.sentAt);
    else if (cut && b.seq <= cut) replayed++;
  });
}
clients.forEach(connect);
async function until(check: () => boolean) {
  const end = Date.now() + 18000;
  while (!check()) {
    assert.ok(Date.now() < end, "client timeout");
    await pause(30);
  }
}
await until(() => clients.every((c) => c.open && c.last >= start + 1));
const synchronized = await seq();
await until(() => clients.every((c) => c.last >= synchronized));
measuring = true;
await pause(8000);
const group = clients.slice(0, 10);
group.forEach((c) => {
  c.ws!.terminate();
  c.open = false;
});
await pause(5600);
cut = await seq();
group.forEach(connect);
await until(() => clients.every((c) => c.last >= cut + 3));
clients.forEach((c) => c.ws!.terminate());
samples.sort((a, b) => a - b);
console.log({
  clients: 50,
  start,
  cut,
  replayed,
  samples: samples.length,
  minRTT: best,
  offset,
  p50: samples[Math.floor(samples.length * 0.5)],
  p95: samples[Math.floor(samples.length * 0.95)],
  max: samples.at(-1),
});
assert.ok(replayed >= 10 && samples.length >= 250 && samples.at(-1)! < 1000);
