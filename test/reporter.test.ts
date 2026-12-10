import { describe, expect, it, vi } from "vitest";
import PathlyReporter, { readJourneys } from "../src/reporter.js";
import { monitorJourney, journey, runJourney, AUDIT_URL } from "../src/index.js";

function annotated(name: string) {
  const info = { annotations: [] as Array<{ type: string; description?: string }> };
  monitorJourney(info, journey(name).goto("https://shop.example.com").assertText("Thank you"));
  return info.annotations;
}

function run(reporter: PathlyReporter) {
  reporter.onTestEnd({ id: "1", title: "checkout", annotations: annotated("Checkout") }, { status: "passed", retry: 0 });
  reporter.onTestEnd({ id: "2", title: "contact", annotations: annotated("Contact form") }, { status: "failed", retry: 0 });
  reporter.onTestEnd({ id: "3", title: "home", annotations: [] }, { status: "skipped", retry: 0 });
  return reporter.onEnd();
}

describe("reporter", () => {
  it("prints the local summary and the audit link without a key", async () => {
    const log = vi.fn();
    const fetch = vi.fn();
    await run(new PathlyReporter({ env: {}, log, fetch }));
    const out = log.mock.calls[0][0] as string;
    expect(out).toContain("1 passed, 1 failed, 0 flaky, 1 skipped");
    expect(out).toContain("ok   Checkout");
    expect(out).toContain("FAIL Contact form");
    expect(out).toContain(AUDIT_URL);
    expect(AUDIT_URL).toBe("https://pathlyhq.com/en?utm_source=npm&utm_medium=playwright");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calls nothing with a key until creation is asked", async () => {
    const log = vi.fn();
    const fetch = vi.fn();
    await run(new PathlyReporter({ env: { PATHLY_API_KEY: "k" }, log, fetch }));
    expect(fetch).not.toHaveBeenCalled();
    expect(log.mock.calls[0][0]).toContain("PATHLY_CREATE_SCENARIOS=1");
  });

  it("creates only the passing journeys when asked", async () => {
    const log = vi.fn();
    const bodies: any[] = [];
    const fetch = vi.fn(async (_url: string, init: any) => {
      if (init.method === "GET") return { ok: true, status: 200, json: async () => ({ items: [], nextCursor: null }) };
      bodies.push(JSON.parse(init.body));
      return { ok: true, status: 201, json: async () => ({ id: "scn_9" }) };
    });
    await run(new PathlyReporter({ env: { PATHLY_API_KEY: "k", PATHLY_CREATE_SCENARIOS: "1" }, log, fetch }));
    expect(bodies.map((b) => b.name)).toEqual(["Checkout"]);
    const out = log.mock.calls[0][0] as string;
    expect(out).toContain("created  Checkout (scn_9)");
    expect(out).toContain("1 failing journey(s) not sent");
  });

  it("keeps the last retry and counts flaky tests", async () => {
    const log = vi.fn();
    const r = new PathlyReporter({ env: {}, log });
    const test = { id: "1", title: "t", annotations: [], outcome: () => "flaky" as const };
    r.onTestEnd(test, { status: "failed", retry: 0 });
    r.onTestEnd(test, { status: "passed", retry: 1 });
    await r.onEnd();
    expect(log.mock.calls[0][0]).toContain("0 passed, 0 failed, 1 flaky");
  });

  it("ignores foreign or broken annotations", () => {
    expect(readJourneys([{ type: "issue", description: "x" }, { type: "pathly-journey", description: "{" }])).toEqual([]);
  });
});

describe("runJourney", () => {
  it("plays every step on the page", async () => {
    const calls: string[] = [];
    const loc: any = {
      click: async () => calls.push("click"),
      fill: async (v: string) => calls.push(`fill:${v}`),
      selectOption: async (v: string) => calls.push(`select:${v}`),
      press: async (k: string) => calls.push(`press:${k}`),
      waitFor: async () => calls.push("waitFor"),
      first: () => loc,
      filter: () => loc,
    };
    const page: any = {
      goto: async (u: string) => calls.push(`goto:${u}`),
      locator: (s: string) => (calls.push(`loc:${s}`), loc),
      getByText: () => loc,
      keyboard: { press: async (k: string) => calls.push(`key:${k}`) },
      waitForTimeout: async (ms: number) => calls.push(`wait:${ms}`),
      waitForURL: async (fn: (u: URL) => boolean) => calls.push(`url:${fn(new URL("https://s.example/thank_you"))}`),
    };
    await runJourney(
      page,
      journey("j")
        .goto("https://s.example")
        .click("#add")
        .fill("#q", "2")
        .select("#size", "M")
        .press("Enter")
        .wait(10)
        .assertText("Thank you")
        .assertUrl({ includes: "thank_you" }),
    );
    expect(calls).toEqual([
      "goto:https://s.example",
      "loc:#add",
      "click",
      "loc:#q",
      "fill:2",
      "loc:#size",
      "select:M",
      "key:Enter",
      "wait:10",
      "waitFor",
      "url:true",
    ]);
  });
});
