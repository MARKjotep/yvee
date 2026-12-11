import { expect, type Page } from "@playwright/test";

/**
 * Playwright's DOM snapshot streamer keeps a strong Set of observed CSSStyleSheet
 * instances. A retained failure trace is still recorded during a passing test,
 * contaminating any heap snapshot taken before the reporter knows the outcome.
 */
export async function expectTracingNotRetainingStyles(page: Page): Promise<void> {
  const streamer = await page.evaluate(() =>
    Object.getOwnPropertyNames(globalThis).some(key => key.startsWith("__playwright_snapshot_streamer_")),
  );
  expect(streamer, "disable Playwright tracing for CDP heap evidence").toBe(false);
}
