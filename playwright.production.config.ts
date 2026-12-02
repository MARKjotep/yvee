import { defineConfig } from "@playwright/test";

const bunDemoPort = Number(process.env.YVEE_BUN_PORT ?? 3853);
const requestedBase = process.env.YVEE_BUN_BASE_PATH ?? "/";
const baseSegments = requestedBase.split("/").filter(Boolean);
if (baseSegments.some((part) => part === "." || part === ".." || !/^[A-Za-z0-9._~-]+$/.test(part))) {
  throw new Error(`Invalid YVEE_BUN_BASE_PATH: ${requestedBase}`);
}
const basePath = requestedBase === "/" ? "" : `/${baseSegments.join("/")}`;
const appBaseUrl = `http://127.0.0.1:${bunDemoPort}${basePath}`;

export default defineConfig({
  testDir: "./browser",
  testMatch: ["production-smoke.spec.ts", "production-startup-metrics.perf.ts", "production-web-vitals.perf.ts"],
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: `${appBaseUrl}/`,
    trace: "retain-on-failure",
  },
  projects: ["chromium", "firefox", "webkit"].map((name) => ({
    name,
    use: { browserName: name as "chromium" | "firefox" | "webkit" },
  })),
  webServer: [{
    command: `YVEE_BUN_PORT=${bunDemoPort} YVEE_BUN_BASE_PATH=${basePath || "/"} YVEE_BUN_PRODUCTION=1 bun run test/yvee-bun/server.ts`,
    url: `${appBaseUrl}/tasks`,
    reuseExistingServer: false,
  }],
});
