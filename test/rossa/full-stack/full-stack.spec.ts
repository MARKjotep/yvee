import { expect, test, type Page } from "@playwright/test";
import { startLiveServer, type LiveDemo } from "../harness/live-server";

async function pauseClient(page: Page) {
  const release = Promise.withResolvers<void>();
  await page.route("**/fixture.js", async route => {
    await release.promise;
    await route.continue();
  });
  return release.resolve;
}

for (const basePath of ["/", "/journal"]) {
  test.describe(`Rossa and Yvee application at ${basePath}`, () => {
    // The two browser cases share a worker-local host with independent fixtures.
    test.describe.configure({ mode: "default" });
    let demo: LiveDemo;

    test.beforeAll(async () => {
      test.setTimeout(55_000);
      demo = await startLiveServer({ entry: "test/rossa/full-stack/full-stack.live.server.ts", basePath });
    });

    test.afterAll(async () => { await demo?.close(); });

    test("adopts SSR nodes, saves through CSRF, resumes SSE, and releases network resources on navigation", async ({ page, request }) => {
      const response = await request.get(demo.url("/?label=Server%20seed"));
      expect(response.status()).toBe(200);
      const policy = response.headers()["content-security-policy"];
      const nonce = policy?.match(/script-src 'nonce-([^']+)'/)?.[1];
      expect(nonce).toBeTruthy();
      const html = await response.text();
      expect(html).toContain(`nonce="${nonce}"`);
      expect(html).toContain("Server seed");

      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      const releaseClient = await pauseClient(page);
      const counter = page.locator("#count");
      const draft = page.getByRole("textbox", { name: "Draft" });
      const url = demo.url("/?label=Server%20seed");
      const heading = page.getByRole("heading", { name: "Server seed" });

      try {
        await page.goto(url, { waitUntil: "commit" });
        await expect(heading).toBeVisible();
        await expect(counter).toHaveText("0");
        await draft.fill("typed before hydration");
        await counter.evaluate(node => { Reflect.set(window, "ssrCounter", node); });
      } finally {
        releaseClient();
      }

      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      expect(await counter.evaluate(node => node === Reflect.get(window, "ssrCounter"))).toBe(true);
      await expect(draft).toHaveValue("typed before hydration");
      await counter.click();
      await expect(counter).toHaveText("1");

      const unauthorized = await request.post(demo.url("/save"), { data: { text: "no token" } });
      expect(unauthorized.status()).toBe(403);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.locator("#save-status")).toHaveText("saved in browser");
      await expect.poll(async () => {
        const observed = await request.get(demo.url("/observations"));
        return observed.json();
      }).toMatchObject({ saves: 1, mints: 1 });

      await page.getByRole("button", { name: "Connect" }).click();
      await expect(page.locator("#socket-status")).toHaveText("browser:connected,browser:first,browser:second");
      await page.getByRole("button", { name: "Listen" }).click();
      await expect(page.locator("#stream-status")).toHaveText("1:initial,2:resumed");

      await page.getByRole("link", { name: "Second page" }).click();
      await expect(page.getByRole("heading", { name: "Second page" })).toBeVisible();
      await expect(page).toHaveURL(demo.url("/second"));
      await expect.poll(async () => {
        const observed = await request.get(demo.url("/observations"));
        return observed.json();
      }).toMatchObject({ socketCloses: 1, streamCancels: 1 });

      await page.goBack();
      await expect(counter).toHaveText("0");
      expect(errors).toEqual([]);
    });

    test("validates native forms, submits multipart with CSRF, and restores the saved value", async ({ page }) => {
      await page.goto(demo.url("/"));
      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      const note = page.getByRole("textbox", { name: "Note" });
      const submit = page.getByRole("button", { name: "Submit note" });
      const result = page.locator("#form-status");

      await submit.click();
      expect(await note.evaluate(input => (input as HTMLInputElement).validity.valueMissing)).toBe(true);
      await expect(result).toHaveText("idle");

      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.locator("#save-status")).toHaveText("saved in browser");
      await note.fill("Rossa and Yvee");
      await submit.click();
      await expect(result).toHaveText("saved:Rossa and Yvee");

      await page.reload();
      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      await expect(result).toHaveText("idle");
      await page.getByRole("button", { name: "Load saved note" }).click();
      await expect(result).toHaveText("loaded:Rossa and Yvee");
    });

    test("replaces mismatched SSR markup and binds the replacement exactly once", async ({ page }) => {
      const releaseClient = await pauseClient(page);
      const counter = page.locator("#count");
      try {
        await page.goto(demo.url("/"), { waitUntil: "commit" });
        await expect(counter).toHaveText("0");
        await counter.evaluate(node => {
          const mismatch = document.createElement("span");
          mismatch.id = node.id;
          mismatch.textContent = "mismatched server node";
          node.replaceWith(mismatch);
          Reflect.set(window, "ssrMismatch", mismatch);
        });
      } finally {
        releaseClient();
      }

      await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
      await expect(page.getByRole("button", { name: "0", exact: true })).toBeVisible();
      expect(await counter.evaluate(node => node === Reflect.get(window, "ssrMismatch"))).toBe(false);
      await counter.click();
      await expect(counter).toHaveText("1");
    });
  });
}
