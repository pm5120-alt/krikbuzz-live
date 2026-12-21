import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const audio = process.env.TEST_SPEECH_WAV;
const context = await chromium.launchPersistentContext("", {
  ...devices["Pixel 7"],
  channel: "chrome",
  permissions: ["notifications", "microphone"],
  ignoreDefaultArgs: ["--disable-background-networking"],
  args: [
    "--use-fake-device-for-media-stream",
    ...(audio ? ["--use-file-for-fake-audio-capture=" + resolve(audio)] : []),
  ],
});
try {
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base, { timeout: 75000 });
  await page.locator(".live:not(.paused)").waitFor();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.locator("header .login").tap();
  await page.getByText("Try the shared fan account").tap();
  await page.getByText("Sign out").waitFor();
  await page.getByRole("navigation").getByText("Ask", { exact: true }).tap();
  const input = page.getByLabel("Question", { exact: true });
  if (audio) {
    await page.getByLabel("Dictate question").tap();
    await page.waitForFunction(
      () =>
        !!document.querySelector<HTMLInputElement>('[aria-label="Question"]')
          ?.value,
      null,
      { timeout: 22000 },
    );
    const transcript = await input.inputValue();
    console.log("Chrome speech with synthetic audio:", transcript);
    assert.match(transcript, /top scorer/i);
    await page.locator(".ask .send").tap();
    await page.locator("blockquote").first().waitFor();
    assert.match(
      await page.locator("blockquote").first().innerText(),
      /leads with/,
    );
  }
  // Exercise the result and permission-denied paths without a cloud speech dependency.
  await page.evaluate(() => {
    (window as any).__name = (value: unknown) => value;
    class Recognition {
      onresult!: (e: unknown) => void;
      onerror!: (e: unknown) => void;
      start() {
        setTimeout(
          () =>
            sessionStorage.denySpeech
              ? this.onerror({ error: "not-allowed" })
              : this.onresult({
                  resultIndex: 0,
                  results: [[{ transcript: "Who is the top scorer?" }]],
                }),
          100,
        );
      }
      abort() {}
    }
    Object.assign(window, {
      SpeechRecognition: Recognition,
      webkitSpeechRecognition: Recognition,
    });
  });
  await input.fill("x");
  await input.fill("");
  await page.getByLabel("Dictate question").tap();
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLInputElement>('[aria-label="Question"]')
        ?.value === "Who is the top scorer?",
  );
  await page.locator(".ask .send").tap();
  await page
    .locator("blockquote")
    .nth(audio ? 1 : 0)
    .waitFor();
  assert.match(
    await page.locator("blockquote").first().innerText(),
    /leads with/,
  );
  await page.evaluate(() => {
    sessionStorage.denySpeech = "yes";
  });
  await page.getByLabel("Dictate question").tap();
  await page
    .locator(".ask .error")
    .filter({ hasText: "Allow microphone" })
    .first()
    .waitFor();
  console.log(
    "Pass: injected speech result to real Ask endpoint, denied microphone recovery",
  );
  await page.getByRole("navigation").getByText("Feed", { exact: true }).tap();
  if (process.env.TEST_REAL_PUSH === "1") {
    assert.ok(
      base.startsWith("http://127.0.0.1:") ||
        base === "https://krikbuzz-live-fbou.onrender.com",
      "Use loopback or the project demo",
    );
    await page.getByText("Get wicket alerts").tap();
    await page.getByText(/Wicket alerts on/).waitFor({ timeout: 60000 });
    try {
      await page.waitForFunction(
        async () =>
          (await (await navigator.serviceWorker.ready).getNotifications()).some(
            (n) =>
              n.title.includes("Wicket") &&
              n.body.includes("is out") &&
              n.tag.startsWith("wicket-"),
          ),
        null,
        { timeout: 120000 },
      );
      console.log("Pass: simulator wicket received via actual Web Push");
    } finally {
      await page.locator(".alert-toggle").tap();
      await page.getByText("Get wicket alerts").waitFor();
    }
  }
  const cdp = await context.newCDPSession(page);
  const registration = new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      for (const item of registrations)
        if (item.scopeURL === base + "/") resolve(item.registrationId);
    });
  });
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: base,
    registrationId: await registration,
    data: JSON.stringify({ seq: 123456, body: "Kavi Rao is out (bowled)." }),
  });
  await page.waitForFunction(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).some(
      (n) => n.tag === "wicket-123456" && n.body.includes("Kavi Rao"),
    ),
  );
  console.log(
    "Pass: injected browser push to service worker and Chrome notification",
  );
  await cdp.detach();
  await context.setOffline(true);
  await page.reload();

  await page
    .locator(".connection-note")
    .filter({ hasText: "Offline" })
    .waitFor();
  await page.locator(".score").waitFor();
  let unavailable = 0;
  await page.route("**/api/matches/demo/snapshot", async (route) => {
    if (unavailable < 2) {
      unavailable++;
      await route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "Starting server",
      });
    } else await route.continue();
  });
  await context.setOffline(false);
  await page.locator(".live:not(.paused)").waitFor();
  assert.equal(unavailable, 2);
  assert.deepEqual(errors, []);
  console.log("Pass: offline shell, scorecard and reconnect");
} finally {
  await context.close();
}
