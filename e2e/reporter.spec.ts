import { test, expect } from "@playwright/test";
import { journey, monitorJourney } from "../dist/index.js";

test("declares a checkout journey", () => {
  const checkout = journey("Demo checkout")
    .goto("https://shop.example.com/products/mug")
    .click("button[name=add]")
    .assertText("Thank you");
  monitorJourney(test.info(), checkout);
  expect(checkout.steps).toHaveLength(3);
});
