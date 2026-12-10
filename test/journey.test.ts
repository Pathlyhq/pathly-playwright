import { describe, expect, it } from "vitest";
import { journey, toScenarioInput, MAX_STEPS, isJourneyDefinition } from "../src/journey.js";

describe("journey", () => {
  it("builds the steps of the public scenario contract", () => {
    const j = journey("Shop checkout", { intervalSec: 600, tags: ["shop"] })
      .goto("https://shop.example.com/products/mug")
      .click("button[name=add]")
      .fill("#email", "buyer@example.com")
      .fill("#password", "x", { secret: true })
      .press("Enter")
      .waitFor("#checkout", 5000)
      .assertText("Thank you")
      .assertUrl({ includes: "/thank_you" });
    const body = toScenarioInput(j.toJSON(), "playwright");
    expect(body).toEqual({
      name: "Shop checkout",
      type: "browser",
      intervalSec: 600,
      tags: ["playwright", "shop"],
      scenario: {
        steps: [
          { op: "goto", url: "https://shop.example.com/products/mug" },
          { op: "click", selector: "button[name=add]" },
          { op: "fill", selector: "#email", value: "buyer@example.com" },
          { op: "fill", selector: "#password", value: "x", secret: true },
          { op: "press", key: "Enter" },
          { op: "wait_for", selector: "#checkout", timeoutMs: 5000 },
          { op: "assert_text", text: "Thank you" },
          { op: "assert_url", includes: "/thank_you" },
        ],
      },
    });
  });

  it("defaults to 900 s and keeps severity", () => {
    const body = toScenarioInput(
      journey("a", { severity: "critical" }).goto("https://a.example").toJSON(),
      "cypress",
    );
    expect(body.intervalSec).toBe(900);
    expect(body.severity).toBe("critical");
  });

  it("rejects a relative URL, an empty name and a journey not starting with goto", () => {
    expect(() => journey("a").goto("/cart")).toThrow();
    expect(() => journey("  ")).toThrow();
    expect(() => toScenarioInput(journey("a").click("#b").toJSON(), "playwright")).toThrow(/goto/);
    expect(() => journey("a").assertUrl({})).toThrow();
  });

  it("caps the number of steps", () => {
    const j = journey("big").goto("https://a.example");
    for (let i = 1; i < MAX_STEPS; i++) j.wait(1);
    expect(() => j.wait(1)).toThrow(/50/);
  });

  it("recognises a definition", () => {
    expect(isJourneyDefinition(journey("a").goto("https://a.example").toJSON())).toBe(true);
    expect(isJourneyDefinition({ name: "a", steps: [] })).toBe(false);
    expect(isJourneyDefinition("x")).toBe(false);
  });
});
