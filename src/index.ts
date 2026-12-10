import { ANNOTATION_TYPE } from "./constants.js";
import type { Journey, Step } from "./journey.js";

export { journey, Journey, toScenarioInput, MAX_STEPS } from "./journey.js";
export type { Step, JourneyOptions, JourneyDefinition } from "./journey.js";
export { PathlyApi, createMissingJourneys, resolveApiKey, resolveBaseUrl, PathlyApiError } from "./api.js";
export { formatSummary } from "./summary.js";
export { AUDIT_URL, VERSION } from "./constants.js";
export { default as PathlyReporter } from "./reporter.js";

/** Structural subset of Playwright's TestInfo. */
export interface TestInfoLike {
  annotations: Array<{ type: string; description?: string }>;
}

/**
 * Marks the current test as a checkout journey. The reporter reads it at the
 * end of the run; nothing is sent while the test runs.
 *
 *   monitorJourney(test.info(), checkout);
 */
export function monitorJourney(testInfo: TestInfoLike, j: Journey): void {
  testInfo.annotations.push({ type: ANNOTATION_TYPE, description: JSON.stringify(j.toJSON()) });
}

/** Structural subset of Playwright's Page and Locator. */
interface LocatorLike {
  click(): Promise<unknown>;
  fill(value: string): Promise<unknown>;
  selectOption(value: string): Promise<unknown>;
  press(key: string): Promise<unknown>;
  waitFor(options?: { state?: "visible"; timeout?: number }): Promise<unknown>;
  first(): LocatorLike;
  filter(options: { hasText: string | RegExp }): LocatorLike;
}
export interface PageLike {
  goto(url: string): Promise<unknown>;
  locator(selector: string): LocatorLike;
  getByText(text: string | RegExp): LocatorLike;
  keyboard: { press(key: string): Promise<unknown> };
  waitForTimeout(ms: number): Promise<unknown>;
  waitForURL(match: (url: URL) => boolean): Promise<unknown>;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Plays the journey steps with your Playwright page, so the same definition
 * is your test and, once created, the monitored journey.
 */
export async function runJourney(page: PageLike, j: Journey | { steps: Step[] }): Promise<void> {
  for (const step of j.steps) {
    switch (step.op) {
      case "goto":
        await page.goto(step.url);
        break;
      case "click":
        await page.locator(step.selector).first().click();
        break;
      case "fill":
        await page.locator(step.selector).first().fill(step.value);
        break;
      case "select":
        await page.locator(step.selector).first().selectOption(step.value);
        break;
      case "press":
        if (step.selector) await page.locator(step.selector).first().press(step.key);
        else await page.keyboard.press(step.key);
        break;
      case "wait":
        await page.waitForTimeout(step.ms);
        break;
      case "wait_for":
        await page.locator(step.selector).first().waitFor({ state: "visible", timeout: step.timeoutMs });
        break;
      case "assert_text": {
        const re = new RegExp(escapeRegExp(step.text), step.ignoreCase ? "i" : "");
        const loc = step.selector ? page.locator(step.selector).filter({ hasText: re }) : page.getByText(re);
        await loc.first().waitFor({ state: "visible" });
        break;
      }
      case "assert_visible":
        await page.locator(step.selector).first().waitFor({ state: "visible" });
        break;
      case "assert_url":
        await page.waitForURL((url) =>
          (step.includes ? url.href.includes(step.includes) : true) &&
          (step.path ? url.pathname === step.path : true),
        );
        break;
    }
  }
}
