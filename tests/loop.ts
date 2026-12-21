import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { script, points, total } from "../cricket";
const dir = process.argv[2];
if (!dir) {
  const folder = mkdtempSync(join(tmpdir(), "krik-"));
  for (const stage of ["before", "after"]) {
    const p = spawnSync(
      process.execPath,
      ["--import", "tsx", fileURLToPath(import.meta.url), folder, stage],
      { stdio: "inherit" },
    );
    assert.equal(p.status, 0);
  }
} else {
  process.env.DATABASE_URL = "";
  process.env.DATA_DIR = dir;
  const { query, close } = await import("../db");
  const { tick, latest, board } = await import("../hub");
  const plan = script();
  if (process.argv[3] === "before") {
    await query(
      "insert into users(email,name,password_hash) values ('a','A','hash')",
    );
    await query(
      "insert into predictions(user_id,cycle,innings,over_no,bucket) values (1,1,1,1,'6-10')",
    );
    for (let i = 0; i < plan.length; i++) await tick();
    assert.equal(latest().seq, plan.length);
    const summaries = await query("select body from recaps order by seq");
    assert.equal(summaries.length, 2);
    assert.ok(summaries.every((row) => row.body.highlights.length === 3));
    const runs = plan
      .filter((b) => b.innings === 1 && b.over === 1)
      .reduce((n, b) => n + total(b), 0);
    assert.equal((await board())[0].points, points("6-10", runs));
  } else {
    await tick();
    assert.equal(latest().seq, plan.length + 1);
    assert.equal(latest().cycle, 2);
    assert.equal(latest().over, 1);
    assert.equal((await board()).length, 0);
    assert.equal((await board(1))[0].played, 1);
    console.log("Restart and scoring passed at seq", latest().seq);
  }
  await close();
}
