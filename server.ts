import "dotenv/config";
import { pushKey, subscription } from "./push";
import express from "express";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { query } from "./db";
import {
  board,
  history,
  next,
  latest,
  attach,
  replay,
  publish,
  start,
  tick,
} from "./hub";
import { buckets, score, teams } from "./cricket";
import { allow, blocked, ask, abusive, unavailable } from "./ai";
const env = process.env;
if (env.RENDER && !env.JWT_SECRET) throw Error("JWT_SECRET required");
const key = env.JWT_SECRET || randomBytes(32).toString("hex");
const app = express();
const server = createServer(app);
app.disable("x-powered-by");
app.use(express.json({ limit: "24kb" }));
app.use("/api", (_, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const auth = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z
    .string()
    .min(6)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
async function seed(
  email: string,
  password: string,
  name: string,
  role: string,
) {
  await query(
    "insert into users(email,password_hash,name,role) values($1,$2,$3,$4) on conflict(email) do nothing",
    [email.toLowerCase(), await bcrypt.hash(password, 10), name, role],
  );
}
if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD)
  await seed(env.ADMIN_EMAIL, env.ADMIN_PASSWORD, "Match admin", "admin");
await seed("fan@krikbuzz.example", "OpenFan2026", "Guest fan", "fan");
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.get("/api/time", (_, res) =>
  res.json({ now: Date.now(), revision: env.RENDER_GIT_COMMIT }),
);
app.post(["/api/auth/signup", "/api/auth/login"], async (req, res) => {
  const { email, password } = auth.parse(req.body);
  const signup = req.path.endsWith("signup");
  if (signup) {
    const name = z.string().trim().min(1).max(32).parse(req.body.name);
    if (abusive(name)) throw new Problem(422, "Choose another display name.");
    await query(
      "insert into users(email,password_hash,name) values($1,$2,$3)",
      [email, await bcrypt.hash(password, 10), name],
    );
  }
  const [row] = await query("select * from users where email=$1", [email]);
  if (!row || (!signup && !(await bcrypt.compare(password, row.password_hash))))
    throw new Problem(401, "Incorrect email or password.");
  const { password_hash, ...user } = row;
  res.json({
    token: jwt.sign({ sub: String(user.id) }, key, { expiresIn: "7d" }),
    user,
  });
});
app.get("/api/matches", (_, res) => {
  const b = latest();
  res.json({
    matches: [
      {
        id: "demo",
        teams,
        seq: b.seq,
        cycle: b.cycle,
        innings: b.innings,
        over: b.over,
        next: next(),
        score: score(history.filter((x) => x.innings === b.innings)),
      },
    ],
  });
});
const api = express.Router();
app.use("/api/matches/demo", api);
api.get("/balls", async (req, res) => {
  const since = z.coerce
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .parse(req.query.since ?? 0);
  res.json({ balls: await replay(since) });
});
api.get("/leaderboard", async (_, res) =>
  res.json({ leaderboard: await board() }),
);
api.get("/snapshot", async (_, res) => {
  const chat = await query(
    "select c.id,u.name,c.body as text from chat_messages c join users u on c.user_id=u.id order by c.id desc limit 40",
  );
  res.json({
    chat: chat.reverse(),
    leaderboard: await board(),
    balls: history,
    recap: (await query("select body from recaps order by seq desc limit 1"))[0]
      ?.body,
  });
});
api.use(async (req, res, go) => {
  let id;
  try {
    id = jwt.verify(
      req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1] || "",
      key,
      { algorithms: ["HS256"] },
    ).sub;
  } catch {
    throw new Problem(401, "Sign in to continue.");
  }
  const [user] = await query("select id,name,role from users where id=$1", [
    id,
  ]);
  if (!user) throw new Problem(401, "Please sign in again.");
  res.locals.user = user;
  go();
});
api.get("/push-key", async (_, res) => res.json({ key: await pushKey() }));
api.post("/push", async (req, res) => {
  const sub = subscription.parse(req.body);
  if (req.body.remove === true)
    await query(
      "delete from wicket_subscriptions where endpoint=$1 and subscription=$2",
      [sub.endpoint, JSON.stringify(sub)],
    );
  else
    await query(
      "insert into wicket_subscriptions values($1,$2) on conflict(endpoint) do update set subscription=excluded.subscription",
      [sub.endpoint, JSON.stringify(sub)],
    );
  res.json({ ok: true });
});
api.post("/simulate", async (_, res) => {
  if (res.locals.user.role !== "admin") throw new Problem(403, "Admin only.");
  res.json({ advanced: await tick(), seq: latest().seq });
});
api.post("/predictions", async (req, res) => {
  const { innings, over, bucket } = z
    .object({
      innings: z.number().int().min(1).max(2),
      over: z.number().int().min(1).max(20),
      bucket: z.enum(["0-5", "6-10", "11+"]),
    })
    .parse(req.body);
  const target = next();
  if (innings !== target.innings || over !== target.over)
    throw new Problem(409, "Choose the upcoming over.");
  const rows = await query(
    `insert into predictions(user_id,cycle,innings,over_no,bucket)
select $1,$2,$3,$4,$5 where not exists(select 1 from balls where cycle=$2 and innings=$3 and over_no=$4)
returning bucket`,
    [res.locals.user.id, target.cycle, innings, over, bucket],
  );
  if (!rows.length) throw new Problem(409, "Over already started.");
  res.json({ ...target, bucket });
});
const limits = new Map<number, number[]>();
api.post("/chat", async (req, res) => {
  const { id, name } = res.locals.user;
  const text = z.string().trim().min(1).max(240).parse(req.body.text);
  const times = limits.get(id) ?? [];
  limits.set(id, times);
  if (!allow(times, Date.now()))
    throw new Problem(429, "Slow down. Five messages per ten seconds.");
  if (await blocked(text))
    throw new Problem(422, "Please keep the conversation respectful.");
  const [row] = await query(
    "insert into chat_messages(user_id,body) values ($1,$2) returning id",
    [id, text],
  );
  const msg = { type: "chat", id: row.id, name, text };
  publish(msg);
  res.json(msg);
});
const askLimits = new Map<number, number[]>();
api.post("/ask", async (req, res) => {
  const { question, conversation } = z
    .object({
      question: z.string().trim().min(1).max(200),
      conversation: z
        .array(
          z.object({
            question: z.string().trim().min(1).max(200),
            answer: z.string().trim().min(1).max(600),
          }),
        )
        .max(4)
        .default([]),
    })
    .parse(req.body);
  const id = res.locals.user.id;
  const times = askLimits.get(id) ?? [];
  askLimits.set(id, times);
  if (!allow(times, Date.now()))
    throw new Problem(429, "Slow down. Five questions per ten seconds.");
  const answer = await ask(question, history, conversation);
  res.json(answer === unavailable ? { answer, retryable: true } : { answer });
});
app.use(express.static("dist"));
app.use((_, res) =>
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Not found." } }),
);
app.use(((err, req, res, go) => {
  let status =
    err instanceof Problem
      ? err.status
      : err.code === "23505"
        ? 409
        : err instanceof z.ZodError || err.status === 400 || err.status === 413
          ? 400
          : 500;
  if (status === 500) console.error("Request failed", err.code);
  const message =
    err instanceof Problem
      ? err.message
      : status === 409
        ? "Entry already exists."
        : status === 400
          ? "Check your input."
          : "Please retry shortly.";
  res.status(status).json({ error: { code: "HTTP_" + status, message } });
}) as express.ErrorRequestHandler);
await start();
attach(server);
server.listen(
  Number(env.PORT || 3000),
  env.RENDER ? "0.0.0.0" : "127.0.0.1",
  () => console.log("Match service ready"),
);
