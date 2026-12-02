import { expect, test } from "@playwright/test";

async function mountYveeInteraction(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.addScriptTag({ url: "/interaction.js" });
  await page.evaluate(async () => {
    await (window as Window & { yveeInteractionReady?: Promise<void> }).yveeInteractionReady;
  });
}

test("Yvee input keeps composition text, focus, caret edits and node identity", async ({ page }) => {
  await mountYveeInteraction(page);
  const input = page.locator("#yvee-interaction-input");
  const originalNode = await input.evaluateHandle(element => element);

  await input.focus();
  await input.evaluate(element => {
    const control = element as HTMLInputElement;
    control.dispatchEvent(new CompositionEvent("compositionstart", { data: "に", bubbles: true }));
    control.value = "にほん";
    control.dispatchEvent(new InputEvent("input", {
      data: "ほん", inputType: "insertCompositionText", isComposing: true, bubbles: true,
    }));
    control.dispatchEvent(new CompositionEvent("compositionend", { data: "にほん", bubbles: true }));
  });
  await expect(input).toHaveValue("にほん");
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { value: string } }).yveeInteraction?.value))
    .toBe("にほん");
  await expect(input).toBeFocused();

  await input.evaluate(element => (element as HTMLInputElement).setSelectionRange(1, 2, "backward"));
  await page.keyboard.insertText("X");
  await expect(input).toHaveValue("にXん");
  await expect(input).toBeFocused();
  const selection = await input.evaluate(element => {
    const control = element as HTMLInputElement;
    return {
      selectionStart: control.selectionStart,
      selectionEnd: control.selectionEnd,
      selectionDirection: control.selectionDirection,
    };
  });
  expect(selection.selectionStart).toBe(2);
  expect(selection.selectionEnd).toBe(2);
  expect(["none", "forward"]).toContain(selection.selectionDirection);
  expect(await input.evaluate((element, original) => element === original, originalNode)).toBe(true);
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { value: string } }).yveeInteraction?.value))
    .toBe("にXん");
  await originalNode.dispose();
});

test("Yvee contenteditable accepts native edits without replacing the editable node", async ({ page }) => {
  await page.goto("/attributes");
  const editable = page.locator("#attribute-editable");
  const originalNode = await editable.evaluateHandle(element => element);

  await expect(editable).toHaveAttribute("contenteditable", "true");
  await editable.fill("editable draft");
  await expect(editable).toHaveText("editable draft");
  await expect(editable).toBeFocused();
  expect(await editable.evaluate((element, original) => element === original, originalNode)).toBe(true);
  await originalNode.dispose();
});

test("pointer clicks and scrolling preserve Yvee-rendered controls", async ({ page }) => {
  await page.goto("/a");
  const button = page.getByRole("button");
  const originalButton = await button.evaluateHandle(element => element);
  await expect(button).toHaveText("0");

  await button.click();
  await expect(button).toHaveText("1");
  expect(await button.evaluate((element, original) => element === original, originalButton)).toBe(true);

  await page.mouse.wheel(0, 500);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect(await button.evaluate((element, original) => element === original, originalButton)).toBe(true);
  await originalButton.dispose();
});
