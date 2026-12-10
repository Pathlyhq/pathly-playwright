import { test } from "@playwright/test";
import { journey, monitorJourney, runJourney } from "@pathlyhq/playwright";

// Stops on the checkout form: no order is placed.
const wooCheckout = journey("WooCommerce - add to cart and reach checkout", { severity: "critical" })
  .goto("https://shop.example.com/product/your-product/")
  .click("button.single_add_to_cart_button")
  .waitFor(".woocommerce-message")
  .goto("https://shop.example.com/cart/")
  .click("a.checkout-button")
  .assertUrl({ includes: "/checkout" })
  .assertVisible("#billing_email");

test("WooCommerce checkout opens", async ({ page }) => {
  monitorJourney(test.info(), wooCheckout);
  await runJourney(page, wooCheckout);
});
