import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: true,
  use: {
    baseURL: "http://localhost:4190/",
    viewport: { width: 1280, height: 900 },
    // Set PW_CHROME to use a Chrome that is already installed instead of Playwright's own.
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {},
  },
  webServer: {
    command: "npx vite build -c e2e/vite.config.ts && npx vite preview -c e2e/vite.config.ts",
    url: "http://localhost:4190/",
    reuseExistingServer: !process.env.CI,
  },
});
