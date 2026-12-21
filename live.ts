import { useState, useEffect } from "react";
import type { Ball } from "./cricket";
export interface Rank {
  id: number;
  name: string;
  points: number;
  played: number;
}
export interface Message {
  id: number;
  name: string;
  text: string;
}
type Recap = {
  seq: number;
  cycle: number;
  innings: number;
  runs: number;
  wickets: number;
  highlights: string[];
};
type State = {
  recap?: Recap;
  balls: Ball[];
  chat: Message[];
  leaderboard: Rank[];
};
export async function api(path: string, body?: unknown) {
  const session = JSON.parse(localStorage.session || "null");
  const response = await fetch(
    "/api/" + (path.startsWith("auth/") ? path : "matches/demo/" + path),
    {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session?.token,
      },
      signal: AbortSignal.timeout(body ? 35000 : 15000),
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    },
  );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Match server is starting. Please try again shortly.");
  const data = await response.json();
  if (!response.ok) throw Error(data.error?.message || "Request failed.");
  return data;
}
export function useMatch() {
  const [moment, setMoment] = useState<Ball | null>(null);
  useEffect(() => {
    if (!moment) return;
    const timer = window.setTimeout(() => setMoment(null), 1850);
    return () => clearTimeout(timer);
  }, [moment]);
  const [state, set] = useState<State>({
    balls: JSON.parse(localStorage.balls || "[]"),
    chat: [],
    leaderboard: [],
  });
  const [status, show] = useState(navigator.onLine ? "Connecting" : "Offline");
  useEffect(() => {
    let seq = state.balls.at(-1)?.seq || 0,
      stop = false,
      ws: WebSocket | undefined,
      timer: number,
      tries = 0;
    function received(b: Ball, live = false) {
      if (b.seq <= seq) return;
      if (b.seq !== seq + 1) throw Error("Gap");
      seq = b.seq;
      setMoment(
        live && !document.hidden && (b.wicket || b.runs === 4 || b.runs === 6)
          ? b
          : null,
      );
      set((s) => ({
        ...s,
        balls: s.balls.at(-1)?.cycle === b.cycle ? [...s.balls, b] : [b],
      }));
    }
    function retry() {
      if (stop) return;
      show(navigator.onLine ? "Reconnecting" : "Offline");
      clearTimeout(timer);
      timer = window.setTimeout(
        connect,
        Math.min(10000, 500 * 2 ** tries++) + Math.random() * 350,
      );
    }
    let connecting = false;
    async function connect() {
      if (connecting || stop || !navigator.onLine) return;
      connecting = true;
      try {
        const snapshot: State = await api("snapshot");
        if (stop) return;
        const end = snapshot.balls.at(-1)!.seq;
        if (seq && seq < end && end - seq < 1000) {
          const { balls } = await api("balls?since=" + seq);
          if (stop) return;
          for (const b of balls) received(b);
          set((s) => ({ ...snapshot, balls: s.balls }));
        } else {
          set(snapshot);
          seq = end;
        }
        const socket = new WebSocket(
          location.origin.replace(/^http/, "ws") +
            "/ws?matchId=demo&since=" +
            seq,
        );
        ws = socket;
        const handshake = window.setTimeout(() => socket.close(), 12000);
        socket.onopen = () => {
          clearTimeout(handshake);
          show("Live");
          tries = 0;
        };
        socket.onclose = () => {
          clearTimeout(handshake);
          retry();
        };
        socket.onmessage = (e) => {
          const b = JSON.parse(e.data);
          if (b.type === "ball") {
            try {
              received(b, !b.replay);
            } catch {
              socket.close();
            }
          }
          if (b.type === "summary")
            set((s) =>
              s.recap && s.recap.seq > b.seq ? s : { ...s, recap: b },
            );
          if (b.type === "commentary")
            set((s) => ({
              ...s,
              balls: s.balls.map((d) =>
                d.seq === b.seq ? { ...d, commentary: b.commentary } : d,
              ),
            }));
          if (b.type === "leaderboard")
            set((s) => ({ ...s, leaderboard: b.leaderboard }));
          if (b.type === "chat")
            set((s) => ({ ...s, chat: [...s.chat, b].slice(-40) }));
        };
      } catch {
        retry();
      } finally {
        connecting = false;
      }
    }
    function offline() {
      clearTimeout(timer);
      show("Offline");
      ws?.close();
    }
    function online() {
      clearTimeout(timer);
      if (!ws || ws.readyState === WebSocket.CLOSED) void connect();
    }
    function resume() {
      if (document.hidden) setMoment(null);
      if (document.visibilityState === "visible" && navigator.onLine) online();
    }
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void connect();
    return () => {
      stop = true;
      ws?.close();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);
  useEffect(() => {
    if (state.balls.length) localStorage.balls = JSON.stringify(state.balls);
  }, [state.balls]);
  return { ...state, status, moment: status === "Live" ? moment : null };
}
