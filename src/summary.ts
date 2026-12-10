import type { SyncResult } from "./api.js";

export interface RunCounts {
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
}

export interface JourneyOutcome {
  name: string;
  passed: boolean;
}

export interface SummaryInput {
  tool: "playwright" | "cypress";
  counts: RunCounts;
  journeys: JourneyOutcome[];
  hasKey: boolean;
  createEnabled: boolean;
  sync?: SyncResult[];
  auditUrl: string;
}

/** Plain-text summary printed at the end of the run. Never prints step values. */
export function formatSummary(input: SummaryInput): string {
  const { counts, journeys } = input;
  const lines: string[] = [];
  lines.push("");
  lines.push(
    `Pathly | ${counts.passed} passed, ${counts.failed} failed, ${counts.flaky} flaky, ${counts.skipped} skipped`,
  );
  if (journeys.length) {
    lines.push(`Pathly | ${journeys.length} checkout journey(s) declared:`);
    for (const j of journeys) lines.push(`  ${j.passed ? "ok  " : "FAIL"} ${j.name}`);
  }

  if (!input.hasKey) {
    lines.push("Pathly | Free audit of your cart, checkout and forms:");
    lines.push(`  ${input.auditUrl}`);
    return lines.join("\n");
  }

  if (!journeys.length) {
    lines.push("Pathly | API key found. Declare a journey with monitorJourney() to turn a test into a monitored journey.");
    return lines.join("\n");
  }

  if (!input.createEnabled) {
    lines.push(
      "Pathly | API key found. Set PATHLY_CREATE_SCENARIOS=1 (or createScenarios: true) to turn the passing journeys into monitored journeys.",
    );
    return lines.join("\n");
  }

  for (const r of input.sync ?? []) {
    if (r.outcome === "created") lines.push(`  created  ${r.name}${r.id ? ` (${r.id})` : ""}`);
    else if (r.outcome === "exists") lines.push(`  exists   ${r.name}`);
    else lines.push(`  error    ${r.name}: ${r.error ?? "unknown error"}`);
  }
  const skipped = journeys.filter((j) => !j.passed).length;
  if (skipped) lines.push(`Pathly | ${skipped} failing journey(s) not sent: fix the test first.`);
  return lines.join("\n");
}

export function isTruthy(value: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test((value ?? "").trim());
}
