import { expect, test } from "@playwright/test";

test("native dialog exposes its name, dismissal, focus return, and touch target size", async ({ page }) => {
  await page.setContent(`<!doctype html>
    <html lang="en">
      <head>
        <style>
          .touch-control { min-width: 44px; min-height: 44px; }
        </style>
      </head>
      <body>
        <button id="open-dialog" type="button">Open preferences</button>
        <dialog id="preferences" aria-labelledby="preferences-title">
          <h2 id="preferences-title">Preferences</h2>
          <button id="dialog-initial-focus" type="button" autofocus>First preference</button>
          <button id="close-dialog" type="button">Close preferences</button>
        </dialog>
        <button class="touch-control" type="button">Touch action</button>
        <script>
          const opener = document.querySelector("#open-dialog");
          const dialog = document.querySelector("#preferences");
          opener.addEventListener("click", () => dialog.showModal());
          document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
          dialog.addEventListener("close", () => opener.focus());
        </script>
      </body>
    </html>`);

  const opener = page.getByRole("button", { name: "Open preferences" });
  const dialog = page.getByRole("dialog", { name: "Preferences" });
  await opener.click();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "First preference" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await expect(dialog).toBeVisible();
  await page.getByRole("button", { name: "Close preferences" }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  const touchControl = page.getByRole("button", { name: "Touch action" });
  const bounds = await touchControl.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
});
