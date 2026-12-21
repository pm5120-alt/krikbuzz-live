import { expect, test } from "vitest";
import { score, script, points, legal, complete, upcoming } from "../cricket";
const ds = script();
test("extras, wickets and free hits", () => {
  const row = { ...ds[0], runs: 0, extras: 1, wicket: "" };
  const four = ["no-ball", "wide", "leg bye", "bye"].map((extra) => ({
    ...row,
    extra,
  }));
  expect(score(four.slice(0, 2)).freeHit).toBe(true);
  const s = score([
    ...four,
    { ...row, extra: "", extras: 0, wicket: "run out" },
  ]);
  expect(s).toMatchObject({
    runs: 4,
    balls: 3,
    wickets: 1,
    rate: "8.00",
    freeHit: false,
  });
  expect(s.bowl[row.bowler]).toEqual({ runs: 2, balls: 3, wickets: 0 });
  expect(s.bat[row.striker].runs).toBe(0);
});
test("deterministic completed T20 innings", () => {
  expect(ds).toEqual(script());
  let target = Infinity;
  for (const innings of [1, 2]) {
    const list = ds.filter((d) => d.innings === innings);
    let n = 0;
    for (const d of list) {
      expect(d.over).toBe(1 + Math.floor(n / 6));
      if (legal(d)) n++;
      expect(d.striker).toBeTruthy();
      if (d.freeHit) expect(d.wicket).not.toBe("bowled");
    }
    expect(complete(score(list), target)).toBe(true);
    target = score(list).runs + 1;
  }
});
test("prediction boundaries", () => {
  expect([0, 5, 6, 10, 11].map((n) => points("0-5", n))).toEqual([
    10, 10, 3, 3, 0,
  ]);
  expect(upcoming({ ...ds[0], innings: 2, over: 20 }, 3)).toEqual({
    cycle: 4,
    innings: 1,
    over: 1,
  });
});
