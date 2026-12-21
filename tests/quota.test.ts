import { expect, test, vi } from "vitest";
import { model, quotaDelay, blocked } from "../ai";

test("quota cooldown respects Retry-After and doubles to a one-hour cap", () => {
  expect(quotaDelay("120")).toBe(120000);
  expect(
    quotaDelay(
      "Tue, 01 Jan 2030 00:02:00 GMT",
      0,
      Date.parse("2030-01-01T00:00:00Z"),
    ),
  ).toBe(120000);
  expect(quotaDelay(null, 60000)).toBe(120000);
  expect(quotaDelay("invalid", 3600000)).toBe(3600000);
});
test("duplicate concurrent requests share the provider call and skip a throttled primary", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_MODEL", "quota-primary");
  vi.stubEnv("GEMINI_FALLBACK_MODEL", "quota-backup");
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const name = JSON.parse(String(init.body)).model;
    calls.push(name);
    return name === "quota-primary"
      ? new Response(null, { status: 429, headers: { "Retry-After": "90" } })
      : Response.json({ choices: [{ message: { content: "OK" } }] });
  });
  try {
    const request = () => model("system", { question: "same" }, 2000, true);
    expect(await Promise.all([request(), request()])).toEqual(["OK", "OK"]);
    expect(calls).toEqual(["quota-primary", "quota-backup"]);
    expect(await blocked("Great finish")).toBe(false);
    expect(await blocked("Great finish")).toBe(false);
    expect(calls).toEqual(["quota-primary", "quota-backup", "quota-backup"]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
