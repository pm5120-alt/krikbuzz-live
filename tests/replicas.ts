import assert from "node:assert/strict";
import WebSocket from "ws";
import { setTimeout as pause } from "node:timers/promises";

const hosts = ["http://127.0.0.1:3211", "http://127.0.0.1:3212"];
const match = "/api/matches/demo/";
async function post(host: string, path: string, data: unknown, token = "") {
  const response = await fetch(host + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(data),
  });
  assert.equal(response.status, 200, path);
  return response.json();
}
const start = (await (await fetch(hosts[0] + "/api/matches")).json()).matches[0]
  .seq;
const clients = hosts.map((host) => {
  const socket = new WebSocket(
    host.replace("http:", "ws:") + "/ws?matchId=demo&since=" + start,
  );
  const balls: number[] = [];
  const messages: string[] = [];
  socket.on("message", (raw) => {
    const event = JSON.parse(raw.toString());
    if (event.type === "ball") {
      assert.equal(event.seq, start + balls.length + 1);
      balls.push(event.seq);
    }
    if (event.type === "chat") messages.push(event.text);
  });
  return { socket, balls, messages };
});
async function waitFor(check: () => boolean, ms: number) {
  const deadline = Date.now() + ms;
  while (!check()) {
    assert.ok(Date.now() < deadline, "Timed out waiting for both replicas");
    await pause(40);
  }
}
try {
  await waitFor(
    () => clients.every((c) => c.socket.readyState === WebSocket.OPEN),
    5000,
  );
  const { token } = await post(hosts[0], "/api/auth/signup", {
    email: "replica@example.com",
    name: "Fan",
    password: crypto.randomUUID(),
  });
  for (const host of hosts) {
    const text = "Great shot " + new URL(host).port;
    await post(host, match + "chat", { text }, token);
    await waitFor(() => clients.every((c) => c.messages.includes(text)), 1500);
  }
  await waitFor(() => clients.every((c) => c.balls.length >= 4), 15000);
  assert.deepEqual(clients[0].balls.slice(0, 4), clients[1].balls.slice(0, 4));
  for (const c of clients) assert.equal(c.messages.length, 2);
  console.log("Both instances delivered ordered balls and bidirectional chat");
} finally {
  for (const c of clients) c.socket.terminate();
}
