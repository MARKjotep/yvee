import { expect, test } from "@playwright/test";

async function mountYveeInteraction(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.addScriptTag({ url: "/interaction.js" });
  await page.evaluate(async () => { await (window as Window & { yveeInteractionReady?: Promise<void> }).yveeInteractionReady; });
}

test("Yvee-rendered form keeps live input state and native submit/reset behavior", async ({ page }) => {
  await mountYveeInteraction(page);
  const input = page.locator("#yvee-interaction-input");
  await expect(input).toHaveValue("server value");
  await input.fill("edited in browser");
  await expect(input).toHaveValue("edited in browser");
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { value: string } }).yveeInteraction?.value))
    .toBe("edited in browser");

  await page.getByRole("button", { name: "Submit" }).click();
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { submitted?: [string, FormDataEntryValue][] } }).yveeInteraction?.submitted))
    .toEqual([["title", "edited in browser"]]);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(input).toHaveValue("server value");
  expect(await page.evaluate(() => (window as Window & { yveeInteraction?: { value: string } }).yveeInteraction?.value))
    .toBe("server value");
});

test("Yvee-rendered SVG keeps SVG and foreignObject namespace parsing", async ({ page }) => {
  await mountYveeInteraction(page);
  const namespaces = await page.evaluate(() => ({
    svg: document.querySelector("#yvee-interaction-svg")?.namespaceURI,
    foreignObject: document.querySelector("#yvee-interaction-svg foreignObject")?.namespaceURI,
    input: document.querySelector("#yvee-interaction-foreign-input")?.namespaceURI,
    path: document.querySelector("#yvee-interaction-path")?.namespaceURI,
  }));
  expect(namespaces).toEqual({
    svg: "http://www.w3.org/2000/svg",
    foreignObject: "http://www.w3.org/2000/svg",
    input: "http://www.w3.org/1999/xhtml",
    path: "http://www.w3.org/2000/svg",
  });
  await expect(page.locator("#yvee-interaction-foreign-input")).toHaveValue("native");
});

test("native form submission serializes successful controls and validation blocks invalid submit", async ({ page }) => {
  await page.setContent(`<form id="form">
    <input name="title" value="initial" required>
    <input type="checkbox" name="tag" value="a" checked>
    <input type="checkbox" name="tag" value="b">
    <select name="choice"><option value="one">One</option><option value="two" selected>Two</option></select>
    <input type="file" name="upload">
    <button>Submit</button>
  </form>`);
  await page.locator("#form").evaluate((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const entries = [...new FormData(form as HTMLFormElement).entries()] as [string, FormDataEntryValue][];
      (window as unknown as { submitted?: string[][] }).submitted = entries
        .map(([key, value]) => [key, typeof value === "string" ? value : value.name]);
    });
  });
  await page.locator('input[name="upload"]').setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  const initial = await page.locator("#form").evaluate((form) => {
    const data = new FormData(form as HTMLFormElement);
    const entries = [...data.entries()] as [string, FormDataEntryValue][];
    return entries.map(([key, value]) => [key, typeof value === "string" ? value : [value.name, value.size]]);
  });
  expect(initial).toEqual([["title", "initial"], ["tag", "a"], ["choice", "two"], ["upload", ["note.txt", 5]]]);

  await page.getByRole("button", { name: "Submit" }).click();
  expect(await page.evaluate(() => (window as unknown as { submitted?: string[][] }).submitted))
    .toEqual([["title", "initial"], ["tag", "a"], ["choice", "two"], ["upload", "note.txt"]]);
  await page.locator('input[name="title"]').fill("");
  await expect(page.locator('input[name="title"]')).toHaveJSProperty("validity.valid", false);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.locator('input[name="title"]:invalid')).toHaveCount(1);
});

test("dirty controls keep live values until native reset restores defaults", async ({ page }) => {
  await page.setContent(`<form id="form">
    <input name="text" value="server value">
    <input type="checkbox" name="enabled" checked>
    <select name="mode"><option>first</option><option selected>second</option></select>
    <textarea name="notes">saved</textarea>
    <button type="reset">Reset</button>
  </form>`);
  await page.locator('[name="text"]').fill("unsaved");
  await page.locator('[name="enabled"]').uncheck();
  await page.locator('[name="mode"]').selectOption("first");
  await page.locator('[name="notes"]').fill("draft");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator('[name="text"]')).toHaveValue("server value");
  await expect(page.locator('[name="enabled"]')).toBeChecked();
  await expect(page.locator('[name="mode"]')).toHaveValue("second");
  await expect(page.locator('[name="notes"]')).toHaveValue("saved");
});

test("composition, focus and keyboard links retain native browser behavior", async ({ page, browserName }) => {
  await page.setContent(`<input aria-label="Text"><a href="#destination">Continue</a><h2 id="destination" tabindex="-1">Destination</h2>`);
  const input = page.getByRole("textbox", { name: "Text" });
  await input.focus();
  await input.evaluate((element) => {
    const input = element as HTMLInputElement;
    input.dispatchEvent(new CompositionEvent("compositionstart", { data: "に", bubbles: true }));
    input.value = "にほん";
    input.dispatchEvent(new InputEvent("input", { data: "ほん", inputType: "insertCompositionText", isComposing: true, bubbles: true }));
    input.dispatchEvent(new CompositionEvent("compositionend", { data: "にほん", bubbles: true }));
  });
  await expect(input).toHaveValue("にほん");
  await expect(input).toBeFocused();
  // WebKit on macOS excludes links from the default Tab order unless the
  // system's full-keyboard-access preference is enabled.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(page.getByRole("link", { name: "Continue" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#destination$/);
});

test("HTML parser keeps SVG and foreignObject namespace boundaries", async ({ page }) => {
  await page.setContent(`<svg viewBox="0 0 10 10"><foreignObject><input id="inside" value="x"></foreignObject><path id="shape" fill-rule="evenodd"></path></svg>`);
  const namespaces = await page.evaluate(() => ({
    svg: document.querySelector("svg")?.namespaceURI,
    foreignObject: document.querySelector("foreignObject")?.namespaceURI,
    htmlInput: document.querySelector("#inside")?.namespaceURI,
    path: document.querySelector("#shape")?.namespaceURI,
  }));
  expect(namespaces).toEqual({
    svg: "http://www.w3.org/2000/svg",
    foreignObject: "http://www.w3.org/2000/svg",
    htmlInput: "http://www.w3.org/1999/xhtml",
    path: "http://www.w3.org/2000/svg",
  });
  await expect(page.locator("#inside")).toHaveValue("x");
});
