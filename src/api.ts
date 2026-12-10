/**
 * Thin client of the public Pathly API. Only two existing endpoints are used:
 *   GET  /v1/scenarios  (to avoid creating the same journey twice)
 *   POST /v1/scenarios  (type "browser", to turn a test into a monitored journey)
 * There is no endpoint to upload test results yet, so none is called.
 */

import { toScenarioInput, type JourneyDefinition } from "./journey.js";

export const DEFAULT_API_URL = "https://api.pathlyhq.com";

type FetchFn = (url: string, init?: Record<string, unknown>) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export interface ApiOptions {
  apiKey: string;
  baseUrl?: string;
  userAgent: string;
  fetch?: FetchFn;
}

/** `PATHLY_API_KEY` first, `PATHLY_API_TOKEN` (name used by the SDKs) second. */
export function resolveApiKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = (env.PATHLY_API_KEY ?? env.PATHLY_API_TOKEN ?? "").trim();
  return key || null;
}

export function resolveBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return ((env.PATHLY_API_URL ?? "").trim() || DEFAULT_API_URL).replace(/\/+$/, "");
}

export class PathlyApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PathlyApiError";
  }
}

function randomKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export class PathlyApi {
  private readonly baseUrl: string;
  private readonly fetchFn: FetchFn;

  constructor(private readonly opts: ApiOptions) {
    this.baseUrl = (opts.baseUrl ?? DEFAULT_API_URL).replace(/\/+$/, "");
    this.fetchFn = opts.fetch ?? (globalThis.fetch as unknown as FetchFn);
  }

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.opts.apiKey}`,
      Accept: "application/json",
      "User-Agent": this.opts.userAgent,
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      headers["Idempotency-Key"] = randomKey();
    }
    const res = await this.fetchFn(this.baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      throw new PathlyApiError(`Pathly API answered HTTP ${res.status} on ${method} ${path}`, res.status);
    }
    return res.json();
  }

  /** Names of the existing scenarios, across every page. */
  async scenarioNames(): Promise<Set<string>> {
    const names = new Set<string>();
    let cursor: string | null = null;
    for (let page = 0; page < 50; page++) {
      const qs: string = `?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const out = (await this.call("GET", `/v1/scenarios${qs}`)) as {
        items?: Array<{ name?: string }>;
        nextCursor?: string | null;
      };
      for (const item of out.items ?? []) if (item.name) names.add(item.name);
      cursor = out.nextCursor ?? null;
      if (!cursor) break;
    }
    return names;
  }

  async createBrowserScenario(def: JourneyDefinition, tool: string): Promise<{ id: string }> {
    return (await this.call("POST", "/v1/scenarios", toScenarioInput(def, tool))) as { id: string };
  }
}

export interface SyncResult {
  name: string;
  outcome: "created" | "exists" | "error";
  id?: string;
  error?: string;
}

/** Creates the journeys that do not exist yet. Never updates nor deletes. */
export async function createMissingJourneys(
  api: PathlyApi,
  defs: JourneyDefinition[],
  tool: string,
): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  let existing: Set<string>;
  try {
    existing = await api.scenarioNames();
  } catch (e) {
    return defs.map((d) => ({ name: d.name, outcome: "error", error: (e as Error).message }));
  }
  for (const def of defs) {
    if (existing.has(def.name)) {
      results.push({ name: def.name, outcome: "exists" });
      continue;
    }
    try {
      const created = await api.createBrowserScenario(def, tool);
      existing.add(def.name);
      results.push({ name: def.name, outcome: "created", id: created?.id });
    } catch (e) {
      results.push({ name: def.name, outcome: "error", error: (e as Error).message });
    }
  }
  return results;
}
