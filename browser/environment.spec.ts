import { expect, test } from "@playwright/test";

test("denied local storage reads fall back and writes fail at the call site", async ({ page }) => {
  await page.goto("/");
  const outcome = await page.evaluate(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("Storage access denied", "SecurityError"); },
    });
    const fixture = (window as unknown as { fixture: { storage: { local: { get(key: string, fallback: string): { value: string | undefined }; set(key: string, value: string): unknown } } } }).fixture;
    const read = fixture.storage.local.get("denied", "fallback").value;
    try {
      fixture.storage.local.set("denied", "write");
      return { read, writeError: "" };
    } catch (error) {
      return { read, writeError: (error as Error).name };
    }
  });
  expect(outcome).toEqual({ read: "fallback", writeError: "SecurityError" });
});

test("browser target reports its concrete engine version", async ({ page, browser, browserName }) => {
  await page.goto("/");
  expect(browserName).toMatch(/^(chromium|firefox|webkit)$/);
  expect(await page.evaluate(() => navigator.userAgent)).not.toBe("");
  expect(browser.version()).not.toBe("");
});
