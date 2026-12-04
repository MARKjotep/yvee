import { expect, test } from "@playwright/test";
import { startLiveServer } from "../harness/live-server";

// Keep test credentials here. The browser bundle contains neither value.
const email = "markjotep@gmail.com";
const mockPin = "098765";

for (const basePath of ["/", "/journal"]) {
  test(`admin sign-in and guarded navigation at ${basePath}`, async ({ page }) => {
    const demo = await startLiveServer({
      entry: "test/rossa/admin/admin-dashboard.live.server.ts",
      basePath,
      startupPath: "/login",
    });
    try {
      await page.goto(demo.url("/admin"));
      await expect(page).toHaveURL(demo.url("/login"));
      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();

      const denied = page.waitForResponse(response => response.url() === demo.url("/api/admin/session"));
      await page.getByRole("link", { name: "Open dashboard" }).click();
      expect((await denied).status()).toBe(401);
      await expect(page).toHaveURL(demo.url("/login"));
      await expect(page.getByRole("heading", { name: "Admin dashboard" })).toHaveCount(0);

      await page.getByRole("textbox", { name: "Admin email" }).fill(email);
      await page.getByRole("button", { name: "Request PIN" }).click();
      await expect(page.locator("#admin-login-status")).toHaveText("Enter your six-digit test PIN.");

      await page.getByRole("textbox", { name: "Verify email" }).fill(email);
      const pin = page.getByRole("textbox", { name: "Six-digit PIN" });
      await pin.fill("000000");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.locator("#admin-login-status")).toHaveText("PIN verification failed.");
      await pin.fill(mockPin);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(demo.url("/admin"));
      await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
      await expect(page.getByText(email, { exact: true })).toBeVisible();

      const cookies = await page.context().cookies();
      expect(cookies.find(cookie => cookie.name === "rossa_fixture_admin")).toMatchObject({
        httpOnly: true, sameSite: "Strict", path: basePath,
      });
      expect(await page.evaluate(() => document.cookie)).not.toContain("rossa_fixture_admin");

      const reloaded = await page.reload();
      expect(reloaded?.status()).toBe(200);
      expect(reloaded?.headers()["cache-control"]).toBe("no-store");
      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page).toHaveURL(demo.url("/login"));
      await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
      expect((await page.request.get(demo.url("/api/admin/session"))).status()).toBe(401);
    } finally {
      await demo.close();
    }
  });
}
