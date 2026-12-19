import { defineConfig } from "@playwright/test";

// Run the built frontend in isolation so the developer's running server and drafts are untouched.
export default defineConfig({
  testDir: "./browser",
  testMatch: "**/*.e2e.ts",
  use: { baseURL: "http://127.0.0.1:3197" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 -p 3197",
    url: "http://127.0.0.1:3197",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
});
