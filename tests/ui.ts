import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
mkdirSync(".local", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(
    process.env.BASE_URL?.startsWith("https:") ? 60000 : 10000,
  );
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
  await page.locator(".live:not(.paused)").waitFor();
  await page.screenshot({ path: ".local/mobile.png" });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= 360),
  );
  const key = (k: string) => page.keyboard.press(k);
  await key("Tab");
  await key("Enter");
  await page.locator("dialog[open]").waitFor();
  await key("Tab");
  await page.keyboard.type("fan@krikbuzz.example");
  await key("Tab");
  await page.keyboard.type("OpenFan2026");
  await key("Enter");
  await page.getByText("Sign out").waitFor();
  for (let i = 0; i < 7; i++) {
    await key("Tab");
    if (
      await page
        .getByRole("button", { name: "Ask", exact: true })
        .and(page.locator("nav :focus"))
        .count()
    )
      break;
  }
  await page.locator("nav :focus").filter({ hasText: "Ask" }).waitFor();
  await key("Enter");
  await page.locator(".layout>div .ask").waitFor();
  await key("Tab");
  await key("Tab");
  await key("Enter");
  await page.locator("blockquote").waitFor();
  console.log("keyboard answer", await page.locator("blockquote").innerText());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Feed" }).click();
  const bars = page.locator(".bars button");
  assert.equal(await bars.count(), 20);
  await page
    .locator(".art")
    .evaluate((image: HTMLImageElement) => image.decode());
  if (await bars.nth(1).isEnabled()) {
    await bars.first().click();
    await page.locator(".past-balls .dot").first().waitFor();
    assert.ok((await page.locator(".past-balls .dot").count()) >= 6);
    await page.getByRole("button", { name: "Latest", exact: true }).click();
    await page.locator(".past-balls").waitFor({ state: "hidden" });
  }
  await page.screenshot({ path: ".local/desktop.png" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.context().setOffline(true);
  await page.reload();
  await page
    .locator(".connection-note")
    .filter({ hasText: "Offline" })
    .waitFor();
  await page.locator(".score").waitFor();
  await page.context().setOffline(false);
  await page.locator(".live:not(.paused)").waitFor();
  console.log("Offline scorecard and recovery passed");
} finally {
  await browser.close();
}
