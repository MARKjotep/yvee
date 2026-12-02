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

test("denied session storage reads fall back and writes fail at the call site", async ({ page }) => {
  await page.goto("/");
  const outcome = await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(window, "sessionStorage");
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() { throw new DOMException("Storage access denied", "SecurityError"); },
    });
    try {
      const fixture = (window as unknown as { fixture: { storage: { session: { get(key: string, fallback: string): { value: string | undefined }; set(key: string, value: string): unknown } } } }).fixture;
      const read = fixture.storage.session.get("denied", "fallback").value;
      try {
        fixture.storage.session.set("denied", "write");
        return { read, writeError: "" };
      } catch (error) {
        return { read, writeError: (error as Error).name };
      }
    } finally {
      if (original) Object.defineProperty(window, "sessionStorage", original);
      else delete (window as unknown as { sessionStorage?: Storage }).sessionStorage;
    }
  });
  expect(outcome).toEqual({ read: "fallback", writeError: "SecurityError" });
});

test("storage quota errors propagate from the write call", async ({ page }) => {
  await page.goto("/");
  const errorName = await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        return {
          setItem() { throw new DOMException("Storage quota exceeded", "QuotaExceededError"); },
        };
      },
    });
    try {
      const fixture = (window as unknown as { fixture: { storage: { local: { set(key: string, value: string): unknown } } } }).fixture;
      try {
        fixture.storage.local.set("quota", "write");
        return "";
      } catch (error) {
        return (error as Error).name;
      }
    } finally {
      if (original) Object.defineProperty(window, "localStorage", original);
      else delete (window as unknown as { localStorage?: Storage }).localStorage;
    }
  });
  expect(errorName).toBe("QuotaExceededError");
});

test("browser target reports its concrete engine version", async ({ page, browser, browserName }) => {
  await page.goto("/");
  expect(browserName).toMatch(/^(chromium|firefox|webkit)$/);
  expect(await page.evaluate(() => navigator.userAgent)).not.toBe("");
  expect(browser.version()).not.toBe("");
});
