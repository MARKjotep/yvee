import { expect, test } from "@playwright/test";

test("semantic controls keep native keyboard behavior and identity through reactive updates", async ({ page }) => {
  await page.goto("/semantic-interaction");

  const form = page.getByRole("form", { name: "Profile" });
  const status = page.locator("#semantic-interaction [role=status]");
  const name = page.getByRole("textbox", { name: "Display name" });
  const submit = page.getByRole("button", { name: "Save draft" });
  const alerts = page.getByRole("button", { name: "Alerts off" });
  const continueLink = page.getByRole("link", { name: "Continue to edit" });
  const nodes = await Promise.all(
    [form, name, submit, alerts, continueLink].map(locator => locator.evaluateHandle(element => element)),
  );

  await expect(form).toHaveJSProperty("method", "get");
  await expect(name).toHaveAttribute("required", "");
  await expect(submit).toHaveJSProperty("type", "submit");
  await expect(alerts).toHaveAttribute("aria-pressed", "false");
  await expect(status).toHaveAttribute("aria-live", "polite");

  await name.focus();
  await expect(name).toHaveJSProperty("validity.valid", false);
  await page.keyboard.press("Enter");
  await expect(name).toBeFocused();
  await expect(status).toHaveText("Profile not saved");

  await name.fill("Ada");
  await expect(name).toHaveJSProperty("validity.valid", true);
  await submit.press("Enter");
  await expect(status).toHaveText("Profile saved");
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  const updatedLink = page.getByRole("link", { name: "Continue to review" });
  await expect(updatedLink).toHaveAttribute("href", "/accessible-next");
  for (const [locator, node] of [form, name, page.getByRole("button", { name: "Saved", exact: true }), alerts, updatedLink].map((locator, index) => [locator, nodes[index]] as const)) {
    expect(await locator.evaluate((element, original) => element === original, node)).toBe(true);
  }

  await alerts.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Alerts on" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.getByRole("button", { name: "Alerts on" }).evaluate((element, original) => element === original, nodes[3])).toBe(true);

  await Promise.all(nodes.map(node => node.dispose()));
});
