import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mountYveeInteraction(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.addScriptTag({ url: "/interaction.js" });
  await page.evaluate(async () => { await (window as Window & { yveeInteractionReady?: Promise<void> }).yveeInteractionReady; });
}

test("Yvee-rendered form controls keep native validation, successful-control and reset behavior", async ({ page }) => {
  await mountYveeInteraction(page);
  const accessibility = await new AxeBuilder({ page }).include("#yvee-form-controls").analyze();
  expect(
    accessibility.violations.map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      locations: nodes.map(({ target }) => target),
    })),
    "axe violations in the native form-controls fixture",
  ).toEqual([]);

  const required = page.getByLabel("Required title", { exact: true });
  const checked = page.getByLabel("Checked tag", { exact: true });
  const unchecked = page.getByLabel("Unchecked tag", { exact: true });
  const firstRadio = page.getByLabel("First mode", { exact: true });
  const secondRadio = page.getByLabel("Second mode", { exact: true });
  const colors = page.getByLabel("Colors", { exact: true });
  const upload = page.getByLabel("Upload", { exact: true });

  await expect(page.getByLabel("Disabled value", { exact: true })).toBeDisabled();
  await expect(page.getByLabel("Read only value", { exact: true })).toHaveJSProperty("readOnly", true);
  await required.fill("");
  await page.getByRole("button", { name: "Send controls", exact: true }).click();
  await expect(required).toHaveJSProperty("validity.valid", false);
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { formSubmitEvents?: number } }).yveeInteraction?.formSubmitEvents ?? 0)).toBe(0);

  await required.fill("valid title");
  await upload.setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await required.press("Enter");
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { formSubmitted?: [string, string | { name: string; size: number }][] } }).yveeInteraction?.formSubmitted))
    .toEqual([
      ["requiredText", "valid title"],
      ["readonlyText", "readonly default"],
      ["tag", "selected"],
      ["mode", "second"],
      ["colors", "red"],
      ["colors", "blue"],
      ["upload", { name: "note.txt", size: 5 }],
    ]);
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { formSubmitEvents?: number } }).yveeInteraction?.formSubmitEvents)).toBe(1);

  await required.fill("changed title");
  await checked.uncheck();
  await unchecked.check();
  await firstRadio.check();
  await colors.selectOption(["green"]);
  await upload.setInputFiles({ name: "draft.txt", mimeType: "text/plain", buffer: Buffer.from("draft") });
  await page.getByRole("button", { name: "Clear controls", exact: true }).click();

  await expect(required).toHaveValue("required default");
  await expect(page.getByLabel("Read only value", { exact: true })).toHaveValue("readonly default");
  await expect(checked).toBeChecked();
  await expect(unchecked).not.toBeChecked();
  await expect(firstRadio).not.toBeChecked();
  await expect(secondRadio).toBeChecked();
  await expect(colors).toHaveValues(["red", "blue"]);
  await expect(upload).toHaveValue("");
});
