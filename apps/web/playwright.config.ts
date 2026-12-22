// Runs desktop and phone tests against a production web build with isolated API fixtures.

import { defineConfig } from "@playwright/test";

// Run the built frontend in isolation so the developer's running server and drafts are untouched.
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.e2e.ts",
  use: { baseURL: "http://127.0.0.1:3197" },
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 -p 3197",
      url: "http://127.0.0.1:3197",
      env: { SITE_ORIGIN: "http://127.0.0.1:3197", REPORT_API_ORIGIN: "http://127.0.0.1:4197" },
    },
    // Run the public page and card against a disposable backend, never the developer's Neon.
    ...(process.env.TEST_DATABASE_URL
      ? [
          {
            command: "node ../api/tests/reports/browser-fixture.ts",
            url: "http://127.0.0.1:4197/health",
            gracefulShutdown: { signal: "SIGTERM" as const, timeout: 5000 },
          },
        ]
      : []),
  ],
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
});
