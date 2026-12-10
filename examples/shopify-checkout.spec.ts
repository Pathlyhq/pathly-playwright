import { test } from "@playwright/test";
import { journey, monitorJourney, runJourney } from "@pathlyhq/playwright";

// Stops on the checkout page: no order is placed.
const shopifyCheckout = journey("Shopify - add to cart and reach checkout", { severity: "critical" })
  .goto("https://your-store.myshopify.com/products/your-product")
  .click('form[action*="/cart/add"] [type="submit"]')
  .goto("https://your-store.myshopify.com/cart")
  .click('[name="checkout"]')
  .assertUrl({ includes: "/checkouts/" })
  .assertVisible('input[name="email"], #email');

test("Shopify checkout opens", async ({ page }) => {
  monitorJourney(test.info(), shopifyCheckout);
  await runJourney(page, shopifyCheckout);
});
