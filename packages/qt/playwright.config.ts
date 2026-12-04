import { defineConfig } from "@playwright/test";

const port = Number(process.env.QT_FIXTURE_PORT ?? 3861);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./browser",
  fullyParallel: true,
  use: { baseURL },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: { command: "bun run browser/server.ts", url: `${baseURL}/sanitized-html` },
});
