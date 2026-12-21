import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Radio,
  ChartNoAxesColumn,
  MessagesSquare,
  Sparkles,
  Trophy,
  UserRound,
  X,
  Send,
  ArrowRight,
  ChevronDown,
  Mic,
  Activity,
  Crosshair,
  Bell,
  BellRing,
  Check,
  Medal,
  ListOrdered,
} from "lucide-react";
import { useMatch, api } from "./live";
import type { ConversationTurn } from "./ai";
import {
  score,
  teams,
  upcoming,
  overs,
  total,
  buckets,
  type Ball,
} from "./cricket";
import { Stadium, Crest } from "./stadium";
import { Broadcast, headline } from "./broadcast";
import "./style.css";
const tabs = ["Feed", "Predict", "Chat", "Ask", "Leaderboard"];
const icons = [Radio, ChartNoAxesColumn, MessagesSquare, Sparkles, Trophy];
function Dot({ b }: { b: Ball }) {
  return (
    <span
      className={
        "dot " +
        (b.wicket ? "out" : b.runs === 6 ? "six" : b.runs === 4 ? "four" : "")
      }
    >
      {b.wicket
        ? "W"
        : b.extra
          ? (
              {
                "no-ball": "Nb",
                wide: "Wd",
                bye: "B",
                "leg bye": "Lb",
              } as Record<string, string>
            )[b.extra] + (b.runs || "")
          : b.runs || "•"}
    </span>
  );
}
function OverChart({ balls }: { balls: Ball[] }) {
  const latest = balls.at(-1)!.over;
  const [selected, select] = useState<number | null>(null);
  const liveBar = useRef<HTMLButtonElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const overs = Array.from({ length: 20 }, (_, i) => {
    const deliveries = balls.filter((ball) => ball.over === i + 1);
    const runs = deliveries.reduce((sum, d) => sum + total(d), 0);
    return {
      number: i + 1,
      runs,
      wickets: deliveries.filter((d) => d.wicket).length,
      deliveries,
    };
  });
  const peak = Math.max(12, ...overs.map((o) => o.runs));
  const active = overs[(selected ?? latest) - 1];
  useEffect(() => {
    const root = chart.current,
      bar = liveBar.current;
    if (!root || !bar || selected) return;
    function follow(root: HTMLDivElement, bar: HTMLButtonElement) {
      root.scrollLeft = Math.max(
        0,
        bar.offsetLeft + bar.offsetWidth * 2 - root.clientWidth,
      );
    }
    follow(root, bar);
    const observer = new ResizeObserver(() => follow(root, bar));
    observer.observe(root);
    return () => observer.disconnect();
  }, [latest, selected]);
  return (
    <section className="card momentum">
      <h2>
        <ChartNoAxesColumn /> Runs per over
        <small>
          <i /> Wicket
        </small>
      </h2>
      <div
        ref={chart}
        className="bars"
        role="group"
        aria-label="Select an over to inspect"
      >
        {overs.map((o) => (
          <button
            key={o.number}
            ref={o.number === latest ? liveBar : null}
            disabled={o.number > latest}
            aria-label={
              o.number > latest
                ? "Over " + o.number + " pending"
                : "Over " +
                  o.number +
                  ", " +
                  o.runs +
                  " runs, " +
                  o.wickets +
                  " wickets"
            }
            aria-pressed={o.number === active.number}
            onClick={() =>
              select(
                selected === o.number || o.number === latest ? null : o.number,
              )
            }
          >
            <span
              className="bar"
              style={{
                height:
                  o.number > latest
                    ? 4
                    : Math.max(5, Math.round((o.runs / peak) * 62)),
              }}
            >
              {o.number <= latest && <b>{o.runs}</b>}
              {o.wickets > 0 && <i />}
            </span>
            <span>{o.number}</span>
          </button>
        ))}
      </div>
      <div className="over-readout" aria-live="polite">
        <b>Over {active.number}</b>
        {selected ? (
          <>
            <span>
              {active.runs} runs · {active.wickets}{" "}
              {active.wickets === 1 ? "wicket" : "wickets"}
            </span>
            <button onClick={() => select(null)}>
              Latest <ArrowRight size={14} />
            </button>
          </>
        ) : (
          <span>
            {active.runs} {active.runs === 1 ? "run" : "runs"} ·{" "}
            {active.wickets} {active.wickets === 1 ? "wicket" : "wickets"}
          </span>
        )}
      </div>
      {selected && (
        <div className="past-balls">
          {active.deliveries.map((d) => (
            <Dot key={d.seq} b={d} />
          ))}
        </div>
      )}
    </section>
  );
}

function App() {
  const { balls, chat, leaderboard, status, recap, moment } = useMatch();
  const [tab, select] = useState(0),
    [session, login] = useState(JSON.parse(localStorage.session || "null"));
  const [signup, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [conversation, setConversation] = useState<ConversationTurn[]>([]),
    [asking, setAsking] = useState(false),
    [question, setQ] = useState(""),
    [pick, mark] = useState(""),
    [text, write] = useState("");
  const [listening, setListening] = useState(false);
  const recognition = useRef<{ abort: () => void } | null>(null);
  useEffect(
    () => () => {
      recognition.current?.abort();
    },
    [tab, session],
  );
  const [alerts, setAlerts] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const pushSupported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  useEffect(() => {
    if (pushSupported)
      void navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setAlerts(!!sub))
        .catch(() => setAlerts(false));
  }, [pushSupported]);
  async function toggleAlerts() {
    if (!session) {
      dialog.current?.showModal();
      return;
    }
    setAlertBusy(true);
    warn("");
    try {
      if (!alerts && (await Notification.requestPermission()) !== "granted")
        throw Error(
          "Enable notifications in your browser to receive wicket alerts.",
        );
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(Error("Alerts are still starting. Please retry.")),
            10000,
          ),
        ),
      ]);
      const old = await reg.pushManager.getSubscription();
      if (old && alerts) {
        await api("push", { ...old.toJSON(), remove: true });
        await old.unsubscribe();
        setAlerts(false);
      } else {
        const { key } = await api("push-key");
        const sub =
          old ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Uint8Array.from(
              atob(key.replace(/-/g, "+").replace(/_/g, "/")),
              (c) => c.charCodeAt(0),
            ),
          }));
        try {
          await api("push", sub.toJSON());
        } catch (error) {
          if (!old) await sub.unsubscribe();
          throw error;
        }
        setAlerts(true);
      }
    } catch (error) {
      warn(
        error instanceof Error ? error.message : "Wicket alerts unavailable.",
      );
    } finally {
      setAlertBusy(false);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const conversationLog = useRef<HTMLDivElement>(null);
  const scorePanel = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const loaded = balls.length > 0;
  useEffect(() => {
    if (!loaded || !scorePanel.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setCompact(entry.boundingClientRect.bottom <= 33);
      },
      { rootMargin: "-32px 0px 0px 0px" },
    );
    observer.observe(scorePanel.current);
    return () => observer.disconnect();
  }, [loaded]);
  useEffect(() => {
    const log = conversationLog.current;
    if (log) {
      log.scrollTop = log.scrollHeight;
      if (
        tab === 3 &&
        log.getBoundingClientRect().bottom + 85 > window.innerHeight
      )
        log.closest("section")?.scrollIntoView({ block: "nearest" });
    }
  }, [conversation, tab]);
  function go(i: number) {
    select(i);
    window.scrollTo(0, 0);
    warn("");
  }
  async function act(method: string, data: any, done: (r: any) => void) {
    warn("");
    if (!session && !method.startsWith("auth")) {
      dialog.current?.showModal();
      return;
    }
    wait(true);
    try {
      done(await api(method, data));
    } catch (e: any) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  const b = balls.at(-1);
  if (!b)
    return (
      <main role="status">
        <h1>Krikbuzz Live</h1>
        {status === "Offline"
          ? "Offline. Connect to load your first scorecard."
          : "Starting the match centre. The first connection can take about a minute. Retrying automatically…"}
      </main>
    );
  const ds = balls.filter((d) => d.innings === b.innings),
    s = score(ds),
    first = score(balls.filter((d) => d.innings === 1));
  const ix = b.innings - 1,
    over = ds.filter((d) => d.over === b.over),
    next = upcoming(b, b.cycle);
  const id = [next.cycle, next.innings, next.over, session?.user.id].join("-");
  const saved = localStorage.getItem(id);
  const notice = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  const overRuns = over.reduce((n, d) => n + total(d), 0);
  const prediction = (
    <section className="card prediction">
      <h2>
        <Crosshair /> Predict the over
      </h2>
      <small>
        Innings {next.innings} · Over {next.over}
      </small>
      <h3>How many runs will they score?</h3>
      <div className="options">
        {buckets.map((k) => (
          <button
            key={k}
            className={saved === k ? "selected" : ""}
            disabled={!!saved || busy || status !== "Live"}
            onClick={() =>
              act("predictions", { ...next, bucket: k }, () => {
                localStorage.setItem(id, k);
                mark(id + k);
              })
            }
          >
            {saved === k && <Check size={16} />}
            {k.replace("-", "–")}
          </button>
        ))}
      </div>
      <p role="status">
        {saved
          ? "Your pick is in. Results after the over."
          : "Exact pick +10 pts · Adjacent bucket +3 pts"}
      </p>
      {tab === 1 && notice}
    </section>
  );
  async function ask(q: string) {
    q = q.trim();
    if (!q || busy || asking) return;
    if (!session) {
      setQ(q);
      dialog.current?.showModal();
      return;
    }
    setQ(q);
    setAsking(true);
    await act(
      "ask",
      { question: q, conversation: conversation.slice(-4) },
      (r) => {
        if (r.retryable) {
          warn(
            "Gemini is busy. Your question is saved here. Tap send to retry.",
          );
          return;
        }
        setConversation((previous) =>
          [...previous, { question: q, answer: r.answer }].slice(-12),
        );
        setQ("");
      },
    );
    setAsking(false);
  }
  const voice =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  async function dictate() {
    if (recognition.current) {
      recognition.current.abort();
      return;
    }
    warn("");
    let stream: MediaStream | undefined;
    function release() {
      stream?.getTracks().forEach((track) => track.stop());
    }
    try {
      const mic = new voice();
      const control = {
        abort: () => {
          finish();
          mic.abort();
        },
      };
      recognition.current = control;
      mic.lang = "en-IN";
      mic.interimResults = false;
      mic.continuous = false;
      function finish() {
        release();
        if (recognition.current === control) {
          recognition.current = null;
          setListening(false);
        }
      }
      mic.onresult = (event: any) => {
        if (recognition.current !== control) return;
        const words =
          event.results[event.resultIndex ?? 0]?.[0]?.transcript?.trim();
        if (words) setQ(words.slice(0, 200));
        else warn("No speech detected. Try again.");
        finish();
      };
      mic.onerror = (event: any) => {
        finish();
        if (event.error === "aborted") return;
        warn(
          event.error === "not-allowed"
            ? "Allow microphone access to dictate, or type your question."
            : event.error === "no-speech"
              ? "No speech detected. Try again."
              : "Speech recognition unavailable. Type your question.",
        );
      };
      mic.onend = finish;
      setListening(true);
      if (navigator.mediaDevices?.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (recognition.current !== control) {
          release();
          return;
        }
        mic.start(stream.getAudioTracks()[0]);
      } else mic.start();
    } catch (error) {
      release();
      recognition.current = null;
      setListening(false);
      warn(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access to dictate, or type your question."
          : "Speech recognition unavailable. Type your question.",
      );
    }
  }
  const askPanel = (
    <section className="card ask">
      <h2>
        <Sparkles /> Ask the match
      </h2>
      {!conversation.length && (
        <p>Ask Gemini about players, scores or the last over.</p>
      )}
      <div className="chips">
        {[
          "Who is the top scorer?",
          "Run rate?",
          "Last over?",
          "Partnership?",
        ].map((q) => (
          <button disabled={busy} key={q} onClick={() => ask(q)}>
            {q}
          </button>
        ))}
      </div>
      {conversation.length > 0 && (
        <div
          ref={conversationLog}
          className="ask-conversation"
          aria-label="Conversation"
          role="log"
        >
          {conversation.map((turn, i) => (
            <div key={i} className="ask-turn">
              <p className="ask-question">{turn.question}</p>
              <blockquote>
                <Sparkles size={17} aria-hidden="true" />
                <span>{turn.answer}</span>
              </blockquote>
            </div>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <input
          aria-label="Question"
          required
          disabled={asking}
          value={question}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask a question…"
          maxLength={200}
        />
        {voice && (
          <button
            type="button"
            disabled={asking}
            aria-label={listening ? "Stop dictation" : "Dictate question"}
            aria-pressed={listening}
            onClick={dictate}
          >
            <Mic />
          </button>
        )}
        <button className="send" aria-label="Ask" disabled={busy || listening}>
          <ArrowRight />
        </button>
      </form>
      {listening && (
        <p role="status">Listening… Tap the microphone to cancel.</p>
      )}
      {asking && <p role="status">Gemini is thinking…</p>}
      {notice}
    </section>
  );
  const ranks = (
    <section className="card ranks">
      <h2>
        <Trophy /> Leaderboard
      </h2>
      {!leaderboard.length ? (
        <div className="empty">
          <Medal size={28} />
          <p>Standings appear after the first scored pick.</p>
        </div>
      ) : (
        leaderboard.map((r, i) => (
          <div
            className={"row" + (session?.user.id === r.id ? " mine" : "")}
            key={r.id}
          >
            <b>{i + 1}</b>
            <strong>
              {r.name}
              {session?.user.id === r.id ? " (you)" : ""}
            </strong>
            <span>{r.points} pts</span>
          </div>
        ))
      )}
    </section>
  );
  return (
    <>
      <header>
        <div className="wrap">
          <div className="brand">
            <i />
            krik<span>buzz</span>
          </div>
          <button
            className="login"
            disabled={asking}
            onClick={() => {
              warn("");
              if (session) {
                localStorage.removeItem("session");
                login(null);
                setConversation([]);
                setQ("");
              } else dialog.current?.showModal();
            }}
          >
            <UserRound size={16} />
            {session ? "Sign out" : "Sign in"}
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="title">
          <h1>Match centre</h1>
          <span className="format">T20 demo</span>{" "}
          {pushSupported && (
            <button
              className="alert-toggle"
              aria-pressed={alerts}
              disabled={alertBusy}
              onClick={toggleAlerts}
            >
              {alerts ? <BellRing size={16} /> : <Bell size={16} />}
              {alertBusy
                ? "Updating alerts…"
                : alerts
                  ? "Wicket alerts on · Turn off"
                  : "Get wicket alerts"}
            </button>
          )}
        </div>
        {status !== "Live" && (
          <p role="status" className="connection-note">
            {status === "Offline"
              ? "Offline · Last saved scorecard"
              : "Showing the last saved score while we reconnect…"}
          </p>
        )}
        <div className="stick" ref={scorePanel}>
          <section className="hero">
            <Stadium innings={b.innings} />
            {moment && (
              <Broadcast
                key={moment.seq}
                ball={moment}
                score={s.runs + "/" + s.wickets}
              />
            )}
            <div className="meta">
              <span className={"live " + (status === "Live" ? "" : "paused")}>
                <i />
                {status}
              </span>{" "}
              <span>{ix ? "2nd" : "1st"} innings</span>
            </div>
            <div className="scoreline">
              <div className="team">
                <Crest team={ix} />
                <b>{teams[ix]}</b>
                <small>Batting</small>
              </div>
              <div className="score" aria-live="polite" aria-atomic="true">
                <strong key={b.seq}>
                  {s.runs}
                  <span>/{s.wickets}</span>
                </strong>
                <div>
                  {s.overs} <span>/ 20 ov</span>
                </div>
              </div>
              <div className="team">
                <Crest team={1 - ix} />
                <b>{teams[1 - ix]}</b>
                <small>Bowling</small>
              </div>
            </div>
            <div className="rates">
              {ix
                ? s.runs > first.runs
                  ? "Delhi win"
                  : s.balls === 120 || s.wickets === 10
                    ? s.runs === first.runs
                      ? "Match tied"
                      : "Mumbai win"
                    : "Delhi need " +
                      (first.runs + 1 - s.runs) +
                      " from " +
                      (120 - s.balls)
                : "Partnership " +
                  s.stand +
                  (s.stand === 1 ? " run" : " runs")}{" "}
              <span>·</span> CRR {s.rate}
              {ix ? " · Target " + (first.runs + 1) : ""}
            </div>
          </section>
          <div className="strip">
            <b>Over {b.over}</b>
            <div>
              {over.map((d) => (
                <Dot key={d.seq} b={d} />
              ))}
              {Array.from(
                {
                  length:
                    6 -
                    over.filter((x) => !["wide", "no-ball"].includes(x.extra))
                      .length,
                },
                (_, i) => (
                  <span key={i} className="dot blank" />
                ),
              )}
            </div>
            <b>
              {overRuns} {overRuns === 1 ? "run" : "runs"}
            </b>
          </div>
        </div>
        <nav aria-label="Match views">
          {compact && (
            <div className="mini" aria-hidden="true">
              <b>
                {teams[ix]} · {s.runs}/{s.wickets}
              </b>{" "}
              {s.overs} ov{" "}
              <span className={moment ? "mini-call" : undefined}>
                {moment ? headline(moment) : status}
              </span>
            </div>
          )}
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return (
              <button key={t} aria-pressed={tab === i} onClick={() => go(i)}>
                <Icon size={18} />
                {t}
              </button>
            );
          })}
        </nav>
        <div className="layout">
          <div>
            {tab === 0 ? (
              <>
                <OverChart key={b.cycle + "-" + b.innings} balls={ds} />
                <div className="match-tools">
                  {recap && (
                    <details className="card recap">
                      <summary>
                        <Sparkles size={18} />
                        Highlights <ChevronDown size={18} />
                      </summary>
                      <h3>
                        {recap.cycle !== b.cycle ? "Previous match · " : ""}
                        {teams[recap.innings - 1]} · {recap.runs}/
                        {recap.wickets}
                      </h3>
                      <ul>
                        {recap.highlights.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <details className="card scorecard">
                    <summary>
                      <ListOrdered size={18} /> Scorecard{" "}
                      <ChevronDown size={18} />
                    </summary>
                    {[1, 2].slice(0, b.innings).map((i) => {
                      const sc = score(balls.filter((d) => d.innings === i));
                      return (
                        <div key={i}>
                          <h3>
                            {teams[i - 1]} · {sc.runs}/{sc.wickets} ({sc.overs})
                          </h3>
                          {Object.entries(sc.bat).map(([name, r]) => (
                            <div key={name} className="row">
                              <strong>
                                {name}
                                {r.out ? "" : " *"}
                              </strong>
                              {r.runs} ({r.balls})
                            </div>
                          ))}
                          <h3>Bowling</h3>
                          {Object.entries(sc.bowl).map(([name, r]) => (
                            <div key={name} className="row">
                              <strong>{name}</strong>
                              {overs(r.balls)} ov · {r.wickets}/{r.runs}
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </details>
                </div>
                <section className="card feed">
                  <h2>
                    <Activity /> Ball by ball <small>Newest first</small>
                  </h2>
                  {[...ds].reverse().map((d) => (
                    <article
                      key={d.seq}
                      className={
                        d.wicket
                          ? "wicket"
                          : d.runs === 6
                            ? "maximum"
                            : d.runs === 4
                              ? "boundary"
                              : ""
                      }
                    >
                      <time>
                        {d.over - 1}.{d.ball}
                      </time>
                      <Dot b={d} />
                      <div>
                        <b>
                          {d.wicket
                            ? "Wicket!"
                            : d.extra ||
                              (d.runs === 6
                                ? "Six!"
                                : d.runs === 4
                                  ? "Four!"
                                  : d.runs
                                    ? d.runs + " run" + (d.runs > 1 ? "s" : "")
                                    : "Dot ball")}
                        </b>
                        <p>{d.commentary}</p>
                      </div>
                    </article>
                  ))}
                </section>
              </>
            ) : tab === 1 ? (
              prediction
            ) : tab === 2 ? (
              <section className="card chat">
                <h2>
                  <MessagesSquare /> Fan chat
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("chat", { text }, () => write(""));
                  }}
                >
                  <input
                    required
                    value={text}
                    onChange={(e) => write(e.target.value)}
                    aria-label="Message"
                    placeholder="Join the conversation…"
                    maxLength={240}
                  />
                  <button disabled={busy} aria-label="Send" className="send">
                    <Send />
                  </button>
                </form>
                {notice}
                {!chat.length ? (
                  <p>Start the conversation.</p>
                ) : (
                  [...chat].reverse().map((c) => (
                    <article key={c.id}>
                      <span className="avatar" aria-hidden="true">
                        {Array.from(c.name)[0].toUpperCase()}
                      </span>
                      <div>
                        <b>{c.name}</b>
                        <p>{c.text}</p>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : tab === 3 ? (
              askPanel
            ) : (
              ranks
            )}
            {tab === 0 && notice}
          </div>
          <aside>
            {tab !== 1 && prediction}
            {tab !== 3 && askPanel}
            {tab !== 4 && ranks}
          </aside>
        </div>
      </main>
      <dialog ref={dialog} onClose={() => warn("")} aria-label="Account">
        <button
          className="close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>{signup ? "Create your account" : "Sign in to Krikbuzz"}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(
              "auth/" + (signup ? "signup" : "login"),
              Object.fromEntries(new FormData(e.currentTarget)),
              (r) => {
                localStorage.session = JSON.stringify(r);
                login(r);
                dialog.current?.close();
              },
            );
          }}
        >
          {signup && (
            <label>
              Name
              <input name="name" required maxLength={32} />
            </label>
          )}
          <label>
            Email
            <input name="email" required type="email" />
          </label>
          <label>
            Password
            <input type="password" required minLength={6} name="password" />
          </label>
          {notice}
          <button className="send" disabled={busy}>
            {signup ? "Sign up" : "Sign in"}
          </button>
        </form>
        {!signup && (
          <button
            disabled={busy}
            onClick={() =>
              act(
                "auth/login",
                { email: "fan@krikbuzz.example", password: "OpenFan2026" },
                (r) => {
                  localStorage.session = JSON.stringify(r);
                  login(r);
                  dialog.current?.close();
                },
              )
            }
          >
            Try the shared fan account
          </button>
        )}
        <button
          onClick={() => {
            warn("");
            toggle(!signup);
          }}
        >
          {signup ? "Already registered? Sign in" : "New here? Create account"}
        </button>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js");
