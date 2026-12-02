import { defineConfig } from "@playwright/test";

const bunDemoPort = Number(process.env.YVEE_BUN_PORT ?? 3853);

export default defineConfig({
  testDir: "./browser",
  testMatch: ["production-smoke.spec.ts", "production-startup-metrics.perf.ts", "production-web-vitals.perf.ts"],
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${bunDemoPort}`,
    trace: "retain-on-failure",
  },
  projects: ["chromium", "firefox", "webkit"].map((name) => ({
    name,
    use: { browserName: name as "chromium" | "firefox" | "webkit" },
  })),
  webServer: [{
    command: `YVEE_BUN_PORT=${bunDemoPort} YVEE_BUN_PRODUCTION=1 bun run test/yvee-bun/server.ts`,
    url: `http://127.0.0.1:${bunDemoPort}/`,
    reuseExistingServer: false,
  }],
});
