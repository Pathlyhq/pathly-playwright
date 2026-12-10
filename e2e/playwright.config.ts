import { defineConfig } from "@playwright/test";

// Loads the built reporter the same way users do. No browser needed.
export default defineConfig({
  testDir: ".",
  reporter: [["list"], ["../dist/reporter.js"]],
});
