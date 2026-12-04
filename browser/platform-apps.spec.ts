import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const fixtureDir = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(execFileSync("bun", ["run", join(fixtureDir, "fixture/platform-build.ts")], {
  encoding: "utf8",
})) as { client: string; html: string };

test.beforeEach(async ({ page }) => {
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/platform-client.js") {
      await route.fulfill({ body: fixture.client, contentType: "text/javascript" });
    } else if (url.pathname === "/" || url.pathname === "/next") {
      await route.fulfill({ body: fixture.html, contentType: "text/html" });
    } else {
      await route.fulfill({ status: 204, body: "" });
    }
  });
});

test("server markup is adopted, browser navigation works, and an old stop cannot unmount a remount", async ({ page }) => {
  await page.goto("/");
  const adopted = page.locator("#adopted");
  await expect(page.getByRole("heading")).toHaveText("Platform home");
  expect(await page.evaluate(() => (window as any).platform.app.data)).toEqual({});
  expect(await page.evaluate(() => document.querySelector("#adopted") === (window as any).initialAdopted)).toBe(true);

  await page.evaluate(() => (window as any).platform.remount());
  await page.evaluate(() => { (window as any).remountedAdopted = document.querySelector("#adopted"); });
  await page.evaluate(() => (window as any).platform.stopOld());
  expect(await page.evaluate(() => document.querySelector("#adopted") === (window as any).remountedAdopted)).toBe(true);

  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByRole("heading")).toHaveText("Platform next");
  await expect(page).toHaveURL(/\/next$/);
});

test("browser facade reports failed transitions by default and honors a custom error handler", async ({ page }) => {
  const diagnostics: string[] = [];
  page.on("console", message => {
    if (message.type() === "error" && message.text().startsWith("Yvee page transition failed")) {
      diagnostics.push(message.text());
    }
  });

  await page.goto("/");
  await page.evaluate(() => (window as any).platform.app.history.navigate("/failure"));
  await expect.poll(() => diagnostics.length).toBe(1);
  await expect(page.getByRole("heading")).toHaveText("Platform home");

  await page.evaluate(() => {
    const errors: unknown[] = [];
    (window as any).platform.app.onError = (error: unknown) => errors.push(error);
    (window as any).platform.errors = errors;
    (window as any).platform.app.history.navigate("/failure");
  });
  await expect.poll(() => (page.evaluate(() => (window as any).platform.errors.length))).toBe(1);
  await expect.poll(() => diagnostics.length).toBe(1);
  await expect(page.getByRole("heading")).toHaveText("Platform home");
});
