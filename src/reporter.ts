/**
 * Playwright reporter. It only reads the results of your own tests:
 * - without an API key, it prints a local summary and the free audit link;
 * - with PATHLY_API_KEY and PATHLY_CREATE_SCENARIOS=1, it turns the passing
 *   journeys declared with monitorJourney() into browser scenarios through
 *   the public POST /v1/scenarios endpoint.
 *
 *   // playwright.config.ts
 *   reporter: [["list"], ["@pathlyhq/playwright/reporter"]]
 */

import { PathlyApi, createMissingJourneys, resolveApiKey, resolveBaseUrl } from "./api.js";
import { ANNOTATION_TYPE, AUDIT_URL, USER_AGENT } from "./constants.js";
import { isJourneyDefinition, type JourneyDefinition } from "./journey.js";
import { formatSummary, isTruthy, type RunCounts } from "./summary.js";

/* Structural subset of @playwright/test/reporter, to stay dependency-free. */
interface Annotation {
  type: string;
  description?: string;
}
interface TestCaseLike {
  id?: string;
  title: string;
  annotations: Annotation[];
  outcome?: () => "skipped" | "expected" | "unexpected" | "flaky";
}
interface TestResultLike {
  status: "passed" | "failed" | "timedOut" | "skipped" | "interrupted";
  retry: number;
  annotations?: Annotation[];
}

export interface PathlyReporterOptions {
  /** Create the passing journeys as scenarios. Default: PATHLY_CREATE_SCENARIOS. */
  createScenarios?: boolean;
  /** Print the summary. Default true. */
  silent?: boolean;
  /** Injected in tests. */
  env?: Record<string, string | undefined>;
  fetch?: (url: string, init?: Record<string, unknown>) => Promise<any>;
  log?: (text: string) => void;
}

export function readJourneys(annotations: Annotation[] | undefined): JourneyDefinition[] {
  const out: JourneyDefinition[] = [];
  for (const a of annotations ?? []) {
    if (a.type !== ANNOTATION_TYPE || !a.description) continue;
    try {
      const parsed = JSON.parse(a.description);
      if (isJourneyDefinition(parsed)) out.push(parsed);
    } catch {
      /* not ours */
    }
  }
  return out;
}

export default class PathlyReporter {
  private readonly env: Record<string, string | undefined>;
  private readonly log: (text: string) => void;
  /** Last result of each test (retries overwrite earlier attempts). */
  private readonly last = new Map<string, { test: TestCaseLike; result: TestResultLike }>();

  constructor(private readonly options: PathlyReporterOptions = {}) {
    this.env = options.env ?? process.env;
    this.log = options.log ?? ((t) => process.stdout.write(t + "\n"));
  }

  printsToStdio(): boolean {
    return false;
  }

  onTestEnd(test: TestCaseLike, result: TestResultLike): void {
    const key = test.id ?? test.title;
    this.last.set(key, { test, result });
  }

  async onEnd(): Promise<void> {
    const counts: RunCounts = { passed: 0, failed: 0, skipped: 0, flaky: 0 };
    const journeys = new Map<string, { def: JourneyDefinition; passed: boolean }>();

    for (const { test, result } of this.last.values()) {
      const outcome = test.outcome?.();
      if (outcome === "flaky") counts.flaky++;
      else if (result.status === "passed") counts.passed++;
      else if (result.status === "skipped") counts.skipped++;
      else counts.failed++;

      const passed = result.status === "passed";
      const defs = readJourneys([...(result.annotations ?? []), ...(test.annotations ?? [])]);
      for (const def of defs) {
        const prev = journeys.get(def.name);
        journeys.set(def.name, { def, passed: prev ? prev.passed && passed : passed });
      }
    }

    const apiKey = resolveApiKey(this.env);
    const createEnabled = this.options.createScenarios ?? isTruthy(this.env.PATHLY_CREATE_SCENARIOS);
    const list = [...journeys.values()];

    let sync;
    if (apiKey && createEnabled && list.length) {
      const api = new PathlyApi({
        apiKey,
        baseUrl: resolveBaseUrl(this.env),
        userAgent: USER_AGENT,
        fetch: this.options.fetch,
      });
      sync = await createMissingJourneys(
        api,
        list.filter((j) => j.passed).map((j) => j.def),
        "playwright",
      );
    }

    if (this.options.silent) return;
    this.log(
      formatSummary({
        tool: "playwright",
        counts,
        journeys: list.map((j) => ({ name: j.def.name, passed: j.passed })),
        hasKey: !!apiKey,
        createEnabled,
        sync,
        auditUrl: AUDIT_URL,
      }),
    );
  }
}
