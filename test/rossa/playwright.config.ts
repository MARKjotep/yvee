import { defineConfig } from "@playwright/test";

const requestedBase = process.env.YVEE_BUN_BASE_PATH ?? "/";
const segments = requestedBase.split("/").filter(Boolean);
if (segments.some((part) => part === "." || part === ".." || !/^[A-Za-z0-9._~-]+$/.test(part))) {
  throw new Error(`Invalid YVEE_BUN_BASE_PATH: ${requestedBase}`);
}
const basePath = requestedBase === "/" ? "" : `/${segments.join("/")}`;
const baseURL = process.env.YVEE_PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:3853${basePath}/`;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  outputDir: process.env.YVEE_PLAYWRIGHT_OUTPUT_DIR ?? "../../test-results/rossa",
  fullyParallel: true,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: ["chromium", "firefox", "webkit"].map((name) => ({
    name,
    use: { browserName: name as "chromium" | "firefox" | "webkit" },
  })),
});
