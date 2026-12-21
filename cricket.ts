export const teams = ["Mumbai Tides", "Delhi Kites"];
const players = [
  "Kavi Rao,Arun Das,Jay Roy,Sam Dev,Ari Shah,Amal Bose,Dev Sen,Ravi Pal,Kabir Gill,Ish Roy,Aman Lal",
  "Nikhil Jain,Adi Raj,Parth Sen,Vinay Kumar,Ved Nair,Jatin Rao,Yash Patel,Aryan Singh,Om Sethi,Manav Kapur,Vijay Rai",
].map((s) => s.split(","));
export const buckets = ["0-5", "6-10", "11+"];
export function points(bucket: string, runs: number) {
  return [10, 3, 0][
    Math.abs(buckets.indexOf(bucket) - (runs <= 5 ? 0 : runs <= 10 ? 1 : 2))
  ];
}
export type Delivery = {
  innings: number;
  over: number;
  ball: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  extras: number;
  extra: string;
  wicket: string;
  freeHit: boolean;
};
export type Ball = Delivery & {
  seq: number;
  cycle: number;
  matchId: string;
  type: "ball";
  commentary: string;
  sentAt: number;
};
export const legal = (d: Delivery) => !["wide", "no-ball"].includes(d.extra);
export const total = (d: Delivery) => d.runs + d.extras;
export const overs = (n: number) => Math.floor(n / 6) + "." + (n % 6);
export function score(ds: Delivery[]) {
  let runs = 0,
    wickets = 0,
    balls = 0,
    stand = 0,
    fours = 0,
    sixes = 0,
    freeHit = false;
  const bat: Record<string, { runs: number; balls: number; out: boolean }> = {},
    bowl: Record<string, { runs: number; balls: number; wickets: number }> = {};
  for (const d of ds) {
    let a = (bat[d.striker] ??= { runs: 0, balls: 0, out: false });
    bat[d.nonStriker] ??= { runs: 0, balls: 0, out: false };
    let b = (bowl[d.bowler] ??= { runs: 0, balls: 0, wickets: 0 });
    runs += total(d);
    stand += total(d);
    a.runs += d.runs;
    if (d.extra !== "wide") a.balls++;
    if (legal(d)) {
      balls++;
      b.balls++;
      freeHit = false;
    }
    if (d.extra === "no-ball") freeHit = true;
    if (!["bye", "leg bye"].includes(d.extra)) b.runs += total(d);
    if (d.runs === 4) fours++;
    if (d.runs === 6) sixes++;
    if (d.wicket) {
      wickets++;
      stand = 0;
      a.out = true;
      if (d.wicket !== "run out") b.wickets++;
    }
  }
  return {
    runs,
    wickets,
    balls,
    stand,
    fours,
    sixes,
    freeHit,
    overs: overs(balls),
    rate: balls ? ((runs * 6) / balls).toFixed(2) : "0.00",
    bat,
    bowl,
  };
}
export function complete(s: ReturnType<typeof score>, target = Infinity) {
  return s.balls >= 120 || s.wickets >= 10 || s.runs >= target;
}
export function script(seed = 2026) {
  const all: Delivery[] = [];
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  let target = Infinity;
  for (let i = 0; i < 2; i++) {
    let a = 0,
      b = 1,
      next = 2;
    const ds: Delivery[] = [];
    for (;;) {
      const s = score(ds);
      if (complete(s, target)) {
        target = s.runs + 1;
        break;
      }
      const over = Math.floor(s.balls / 6) + 1;
      let pick = random(),
        extra =
          pick < 0.036
            ? "wide"
            : pick < 0.056
              ? "no-ball"
              : pick < 0.07
                ? "bye"
                : pick < 0.09
                  ? "leg bye"
                  : "";
      let wicket =
        !extra && random() < 0.05
          ? s.freeHit || random() < 0.2
            ? "run out"
            : "bowled"
          : "";
      let runs =
        wicket || (extra && extra !== "no-ball")
          ? 0
          : [0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6][Math.floor(random() * 13)];
      const d = {
        innings: i + 1,
        over,
        ball: (s.balls % 6) + 1,
        striker: players[i][a],
        nonStriker: players[i][b],
        bowler: players[1 - i][6 + ((over - 1) % 5)],
        runs,
        extra,
        extras: extra ? 1 : 0,
        wicket,
        freeHit: s.freeHit,
      };
      ds.push(d);
      all.push(d);
      if (wicket) a = next++;
      if ((runs + Number(["bye", "leg bye"].includes(extra))) % 2)
        [a, b] = [b, a];
      if (legal(d) && d.ball === 6) [a, b] = [b, a];
    }
  }
  return all;
}
export function line(d: Delivery, style = 0) {
  const result = d.wicket
    ? "OUT! " + d.wicket
    : d.runs === 6
      ? "SIX!"
      : d.runs === 4
        ? "FOUR!"
        : d.runs
          ? d.runs + " run" + (d.runs === 1 ? "" : "s")
          : d.extra
            ? ""
            : "Dot ball";
  const detail = [result, d.extra, d.freeHit ? "free hit" : ""]
    .filter(Boolean)
    .join(" · ");
  return [
    d.bowler + " to " + d.striker + " — " + detail,
    detail + " — " + d.striker + " facing " + d.bowler,
    d.striker + " against " + d.bowler + ". " + detail,
  ][style];
}
export function upcoming(d: Delivery, cycle: number) {
  if (d.over < 20) return { cycle, innings: d.innings, over: d.over + 1 };
  return {
    cycle: cycle + Number(d.innings === 2),
    innings: 3 - d.innings,
    over: 1,
  };
}
