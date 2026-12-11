import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const referenceApp = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}`;

test("Bun reference home and dashboard routes have no axe violations", async ({ page }) => {
  // Audit the settled palette, not a transient frame of the route fade-in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/dashboard", "/dashboard?tab=analytics", "/dashboard?tab=settings"]) {
    await page.goto(`${referenceApp}${path}`);
    await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
    await expect(page.locator("h1")).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.map(({ id, impact, help, nodes }) => ({
        id,
        impact,
        help,
        locations: nodes.map(({ target }) => target),
      })),
      `axe violations on ${path}`,
    ).toEqual([]);
  }
});

test("dashboard navigation supports keyboard route activation", async ({ page }) => {
  await page.goto(`${referenceApp}/dashboard`);
  const navigation = page.getByRole("navigation", { name: "Dashboard" });
  await expect(navigation).toBeVisible();

  const analytics = navigation.getByRole("link", { name: "Analytics" });
  await analytics.focus();
  await expect(analytics).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/dashboard\?tab=analytics$/);
  await expect(analytics).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Traffic that pays attention." })).toBeVisible();
});
