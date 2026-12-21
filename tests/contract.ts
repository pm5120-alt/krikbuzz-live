import "dotenv/config";
import assert from "node:assert/strict";
import WebSocket from "ws";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
let token = "";
async function api(path: string, body?: unknown, status = 200) {
  const res = await fetch(base + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, status, path + " returned " + res.status);
  const data = await res.json();
  if (status !== 200) assert.ok(data.error.message);
  return data;
}
const path = "matches/demo/";
const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws?matchId=demo");
const events: any[] = [];
ws.on("message", (m) => events.push(JSON.parse(m.toString())));
await new Promise<void>((resolve, reject) => {
  ws.once("open", resolve);
  ws.once("error", reject);
});
assert.deepEqual(await api("health"), { status: "ok" });
await api(path + "chat", { text: "hello" }, 401);
const login = {
  email: "check" + Date.now() + "@example.com",
  password: crypto.randomUUID(),
};
const account = await api("auth/signup", {
  ...login,
  name: "Contract fan",
  role: "admin",
});
assert.equal(account.user.role, "fan");
assert.ok(account.token);
token = (await api("auth/login", login)).token;
await api(path + "simulate", {}, 403);
assert.match((await api(path + "push-key")).key, /^[A-Za-z0-9_-]{87}$/);
await api(
  path + "push",
  { endpoint: "https://example.com/", keys: { auth: "x", p256dh: "y" } },
  400,
);
const m = (await api("matches")).matches[0];
assert.equal(m.id, "demo");
const { balls } = await api(path + "balls?since=" + Math.max(0, m.seq - 3));
assert.ok(balls.length >= Math.min(3, m.seq));
balls.forEach((b: any, i: number) =>
  assert.equal(b.seq, Math.max(0, m.seq - 3) + i + 1),
);
await api(
  path + "predictions",
  { innings: m.innings, over: m.over, bucket: "0-5" },
  409,
);
await api(path + "predictions", { ...m.next, bucket: "1-2" }, 400);
const pick = { ...(await api("matches")).matches[0].next, bucket: "6-10" };
await api(path + "predictions", pick);
await api(path + "predictions", pick, 409);
assert.ok(Array.isArray((await api(path + "leaderboard")).leaderboard));
await api(path + "chat", { text: "you idiot" }, 422);
const sent = await Promise.all(
  Array.from({ length: 4 }, (_, i) =>
    api(path + "chat", {
      text: ["Nice over", "Good cricket", "What a match", "Great effort"][i],
    }),
  ),
);
await api(path + "chat", { text: "hello" }, 429);
await new Promise((r) => setTimeout(r, 300));
assert.ok(
  sent.every((row) => events.some((e) => e.type === "chat" && e.id === row.id)),
);
assert.ok(!events.some((e) => e.type === "chat" && e.text === "you idiot"));
ws.close();
const question = "Who is the top scorer?";
const answer = (await api(path + "ask", { question })).answer;
assert.ok(typeof answer === "string" && answer.trim());
const followUp = await api(path + "ask", {
  question: "How many balls has that player faced?",
  conversation: [{ question, answer }],
});
assert.ok(typeof followUp.answer === "string" && followUp.answer.trim());
if (
  [
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3111",
    "https://krikbuzz-live-fbou.onrender.com",
  ].includes(base) &&
  process.env.ADMIN_EMAIL &&
  process.env.ADMIN_PASSWORD
) {
  token = (
    await api("auth/login", {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    })
  ).token;
  assert.ok((await api(path + "simulate", {})).seq);
}
console.log("HTTP contract passed", base);
