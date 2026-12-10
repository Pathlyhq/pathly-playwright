import { describe, expect, it, vi } from "vitest";
import { PathlyApi, createMissingJourneys, resolveApiKey, resolveBaseUrl } from "../src/api.js";
import { journey } from "../src/journey.js";

function fakeFetch(pages: unknown[], createStatus = 201) {
  const calls: Array<{ url: string; init: any }> = [];
  let page = 0;
  const fn = vi.fn(async (url: string, init: any) => {
    calls.push({ url, init });
    if (init.method === "GET") return { ok: true, status: 200, json: async () => pages[page++] };
    return {
      ok: createStatus < 400,
      status: createStatus,
      json: async () => ({ id: "scn_1", name: JSON.parse(init.body).name }),
    };
  });
  return { fn, calls };
}

const def = (name: string) => journey(name).goto("https://shop.example.com").toJSON();

describe("api", () => {
  it("reads PATHLY_API_KEY, then PATHLY_API_TOKEN", () => {
    expect(resolveApiKey({ PATHLY_API_KEY: " k1 ", PATHLY_API_TOKEN: "k2" })).toBe("k1");
    expect(resolveApiKey({ PATHLY_API_TOKEN: "k2" })).toBe("k2");
    expect(resolveApiKey({})).toBeNull();
    expect(resolveBaseUrl({})).toBe("https://api.pathlyhq.com");
    expect(resolveBaseUrl({ PATHLY_API_URL: "http://localhost:3000/" })).toBe("http://localhost:3000");
  });

  it("creates only the missing journeys, with the documented headers", async () => {
    const { fn, calls } = fakeFetch([
      { items: [{ name: "Existing" }], nextCursor: "c2" },
      { items: [{ name: "Other" }], nextCursor: null },
    ]);
    const api = new PathlyApi({ apiKey: "secret", userAgent: "ua/1", fetch: fn });
    const res = await createMissingJourneys(api, [def("Existing"), def("New")], "playwright");
    expect(res).toEqual([
      { name: "Existing", outcome: "exists" },
      { name: "New", outcome: "created", id: "scn_1" },
    ]);
    expect(calls[0].url).toBe("https://api.pathlyhq.com/v1/scenarios?limit=100");
    expect(calls[1].url).toBe("https://api.pathlyhq.com/v1/scenarios?limit=100&cursor=c2");
    const post = calls[2];
    expect(post.url).toBe("https://api.pathlyhq.com/v1/scenarios");
    expect(post.init.method).toBe("POST");
    expect(post.init.headers.Authorization).toBe("Bearer secret");
    expect(post.init.headers["Idempotency-Key"]).toBeTruthy();
    expect(JSON.parse(post.init.body).type).toBe("browser");
  });

  it("reports errors without throwing", async () => {
    const { fn } = fakeFetch([{ items: [], nextCursor: null }], 402);
    const api = new PathlyApi({ apiKey: "k", userAgent: "ua", fetch: fn });
    const res = await createMissingJourneys(api, [def("A")], "playwright");
    expect(res[0].outcome).toBe("error");
    expect(res[0].error).toMatch(/402/);

    const down = vi.fn(async () => {
      throw new Error("network down");
    });
    const res2 = await createMissingJourneys(
      new PathlyApi({ apiKey: "k", userAgent: "ua", fetch: down }),
      [def("A")],
      "playwright",
    );
    expect(res2).toEqual([{ name: "A", outcome: "error", error: "network down" }]);
  });
});
