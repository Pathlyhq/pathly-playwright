/**
 * A journey is a plain description of a checkout path (open page, fill,
 * click, check a text...). It maps 1:1 to the `scenario.steps` accepted by
 * the public `POST /v1/scenarios` endpoint (type "browser"). Nothing here
 * runs or watches anything on its own.
 */

export type Step =
  | { op: "goto"; url: string }
  | { op: "click"; selector: string; text?: string; label?: string }
  | { op: "fill"; selector: string; value: string; secret?: boolean; label?: string }
  | { op: "select"; selector: string; value: string; label?: string }
  | {
      op: "press";
      key: "Enter" | "Escape" | "Tab" | "ArrowDown" | "ArrowUp" | "Space";
      selector?: string;
    }
  | { op: "wait"; ms: number }
  | { op: "wait_for"; selector: string; timeoutMs?: number }
  | { op: "assert_text"; text: string; selector?: string; ignoreCase?: boolean }
  | { op: "assert_visible"; selector: string }
  | { op: "assert_url"; includes?: string; path?: string };

export interface JourneyOptions {
  /** Interval between two checks once monitored, in seconds. Default 900. */
  intervalSec?: number;
  /** Tags of the scenario. `playwright` or `cypress` is added. */
  tags?: string[];
  severity?: "critical" | "major" | "minor";
}

export interface JourneyDefinition {
  name: string;
  steps: Step[];
  options: JourneyOptions;
}

/** Limits of the public API contract (`ScenarioCreateSchema`). */
export const MAX_STEPS = 50;
export const MAX_NAME_LENGTH = 120;

export class Journey {
  readonly name: string;
  readonly steps: Step[] = [];
  readonly options: JourneyOptions;

  constructor(name: string, options: JourneyOptions = {}) {
    const trimmed = (name ?? "").trim();
    if (!trimmed || trimmed.length > MAX_NAME_LENGTH) {
      throw new Error(`Journey name must be 1 to ${MAX_NAME_LENGTH} characters.`);
    }
    this.name = trimmed;
    this.options = { ...options };
  }

  private add(step: Step): this {
    if (this.steps.length >= MAX_STEPS) {
      throw new Error(`A journey has at most ${MAX_STEPS} steps.`);
    }
    this.steps.push(step);
    return this;
  }

  goto(url: string): this {
    // Throws on a relative URL: the API needs an absolute one.
    new URL(url);
    return this.add({ op: "goto", url });
  }

  click(selector: string, extra: { text?: string; label?: string } = {}): this {
    return this.add({ op: "click", selector, ...extra });
  }

  /** `secret: true` keeps the value encrypted at rest on the Pathly side. */
  fill(selector: string, value: string, extra: { secret?: boolean; label?: string } = {}): this {
    return this.add({ op: "fill", selector, value, ...extra });
  }

  select(selector: string, value: string): this {
    return this.add({ op: "select", selector, value });
  }

  press(key: Extract<Step, { op: "press" }>["key"], selector?: string): this {
    return this.add(selector ? { op: "press", key, selector } : { op: "press", key });
  }

  wait(ms: number): this {
    return this.add({ op: "wait", ms: Math.round(ms) });
  }

  waitFor(selector: string, timeoutMs?: number): this {
    return this.add(
      timeoutMs === undefined
        ? { op: "wait_for", selector }
        : { op: "wait_for", selector, timeoutMs: Math.round(timeoutMs) },
    );
  }

  assertText(text: string, selector?: string): this {
    return this.add(selector ? { op: "assert_text", text, selector } : { op: "assert_text", text });
  }

  assertVisible(selector: string): this {
    return this.add({ op: "assert_visible", selector });
  }

  assertUrl(match: { includes?: string; path?: string }): this {
    if (!match.includes && !match.path) {
      throw new Error("assertUrl needs `includes` or `path`.");
    }
    return this.add({ op: "assert_url", ...match });
  }

  toJSON(): JourneyDefinition {
    return { name: this.name, steps: [...this.steps], options: { ...this.options } };
  }
}

export function journey(name: string, options?: JourneyOptions): Journey {
  return new Journey(name, options);
}

/** Checks a definition read back from an annotation or a task payload. */
export function isJourneyDefinition(value: unknown): value is JourneyDefinition {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === "string" &&
    v.name.length > 0 &&
    Array.isArray(v.steps) &&
    v.steps.length > 0 &&
    v.steps.length <= MAX_STEPS &&
    v.steps.every((s) => !!s && typeof (s as { op?: unknown }).op === "string")
  );
}

/**
 * Body of `POST /v1/scenarios` for a browser journey, as defined by the
 * public contract: `{ name, type: "browser", intervalSec, scenario: { steps } }`.
 */
export function toScenarioInput(def: JourneyDefinition, tool: string): Record<string, unknown> {
  const first = def.steps[0];
  if (!first || first.op !== "goto") {
    throw new Error(`Journey "${def.name}" must start with goto(url).`);
  }
  const tags = Array.from(new Set([tool, ...(def.options.tags ?? [])])).slice(0, 10);
  const body: Record<string, unknown> = {
    name: def.name,
    type: "browser",
    intervalSec: def.options.intervalSec ?? 900,
    tags,
    scenario: { steps: def.steps },
  };
  if (def.options.severity) body.severity = def.options.severity;
  return body;
}
