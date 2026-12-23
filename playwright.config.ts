import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".playwright/test-results",
  reporter: [["list"], ["html", { outputFolder: ".playwright/report", open: "never" }]],
  globalTeardown: "./tests/e2e/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: [
    { command: "node scripts/mock-razorpay.mjs", port: 3201, reuseExistingServer: false, timeout: 30_000 },
    {
      command: "bash scripts/test-server.sh",
      url: `http://localhost:${PORT}/login`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      testIgnore: [/mobile\.spec\.ts/, /auth\.setup\.ts/],
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 }, storageState: "tests/e2e/.auth/owner.json" },
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel: "chrome", storageState: "tests/e2e/.auth/owner.json" },
      dependencies: ["setup", "desktop"],
    },
  ],
});
