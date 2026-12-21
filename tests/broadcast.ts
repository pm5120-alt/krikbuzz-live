import { chromium, type WebSocketRoute } from "playwright";
import assert from "node:assert/strict";
import { script, line } from "../cricket";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(4000);
  const seed = script()[2];
  let seq = 0;
  function ball(runs: number, wicket = "") {
    return {
      ...seed,
      type: "ball",
      seq: ++seq,
      cycle: 1,
      runs,
      wicket,
      freeHit: false,
      commentary: line({ ...seed, runs, wicket }),
    };
  }
  const first = ball(6);
  let ws!: WebSocketRoute;
  await page.routeWebSocket("**/ws?*", (socket) => {
    ws = socket;
  });
  await page.route("**/demo/snapshot", (route) =>
    route.fulfill({ json: { balls: [first], chat: [], leaderboard: [] } }),
  );
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
  await page.locator(".live:not(.paused)").waitFor();
  const overlay = page.locator(".broadcast");
  assert.equal(await overlay.count(), 0);
  ws.send(JSON.stringify({ ...ball(4), replay: true }));
  await page.locator(".score strong").filter({ hasText: "10/0" }).waitFor();
  assert.equal(await overlay.count(), 0);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const [label, delivery] of [
      ["four", ball(4)],
      ["six", ball(6)],
      ["wicket", ball(0, "bowled")],
    ] as const) {
      ws.send(JSON.stringify(delivery));
      await page.locator(".call-" + label).waitFor();
      await page.waitForTimeout(780);
      assert(await page.locator(".call-caption").isVisible());
      const rect = await page.locator(".call-title").boundingBox();
      assert(rect && rect.x > 0 && rect.x + rect.width < width);
      if (process.env.SAVE_PREVIEWS)
        await page
          .locator(".hero")
          .screenshot({ path: ".local/" + label + width + ".png" });
      await overlay.waitFor({ state: "detached" });
      ws.send(JSON.stringify(delivery));
      await page.waitForTimeout(80);
      assert.equal(await overlay.count(), 0);
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [label, event] of [
    ["wicket", ball(0, "run out")],
    ["four", ball(4)],
    ["six", ball(6)],
  ] as const) {
    ws.send(JSON.stringify(event));
    await page.locator(".call-" + label).waitFor();
    assert.equal(
      await overlay.evaluate(
        (el) => el.getAnimations({ subtree: true }).length,
      ),
      0,
    );
  }
  ws.send(JSON.stringify(ball(1)));
  await overlay.waitFor({ state: "detached" });
  console.log("Broadcast checks passed on mobile, desktop and reduced motion");
} finally {
  await browser.close();
}
