import { defineConfig } from "@playwright/test";
import type { BunDemoOptions } from "./browser/fixture/bun-demo-test";

const bunDemoPort = Number(process.env.YVEE_BUN_PORT ?? 3853);
const requestedBase = process.env.YVEE_BUN_BASE_PATH ?? "/";
const baseSegments = requestedBase.split("/").filter(Boolean);
if (baseSegments.some((part) => part === "." || part === ".." || !/^[A-Za-z0-9._~-]+$/.test(part))) {
  throw new Error(`Invalid YVEE_BUN_BASE_PATH: ${requestedBase}`);
}
const basePath = requestedBase === "/" ? "" : `/${baseSegments.join("/")}`;
const bunDemoOrigin = `http://127.0.0.1:${bunDemoPort}`;
const appBaseUrl = `${bunDemoOrigin}${basePath}`;
const lifecycleSoakEnabled = process.env.YVEE_LIFECYCLE_SOAK === "1";
const lifecyclePlateauEnabled = process.env.YVEE_LIFECYCLE_PLATEAU === "1";
const lifecycleIdentitiesEnabled = process.env.YVEE_LIFECYCLE_IDENTITIES === "1";
const productionSpecs = ["production-smoke.spec.ts", "production-startup-metrics.perf.ts", "production-web-vitals.perf.ts", "seo-reference.integration.spec.ts"];
if (lifecycleSoakEnabled) productionSpecs.push("production-navigation-soak.perf.ts");
if (lifecyclePlateauEnabled) productionSpecs.push("production-navigation-plateau.perf.ts");
if (lifecycleIdentitiesEnabled) productionSpecs.push("production-navigation-identities.perf.ts");

export default defineConfig<BunDemoOptions>({
  testDir: "./browser",
  testMatch: productionSpecs,
  outputDir: process.env.YVEE_PLAYWRIGHT_OUTPUT_DIR ?? "test-results/production",
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: `${appBaseUrl}/`,
    bunDemoOrigin,
    trace: "retain-on-failure",
  },
  projects: ["chromium", "firefox", "webkit"].map((name) => ({
    name,
    use: { browserName: name as "chromium" | "firefox" | "webkit" },
  })),
  webServer: [{
    command: `YVEE_BUN_PORT=${bunDemoPort} YVEE_BUN_BASE_PATH=${basePath || "/"} YVEE_BUN_PRODUCTION=1 bun run examples/yvee-bun/server.ts`,
    url: `${appBaseUrl}/tasks`,
    reuseExistingServer: false,
  }],
});
