import { expect, test, type Page } from "@playwright/test";
import { startLiveServer, type LiveDemo } from "../harness/live-server";

const mounts = ["/", "/journal"] as const;
const mounted = (base: string, path: string) => `${base === "/" ? "" : base}${path}` || "/";

for (const basePath of mounts) {
  test.describe(`browser route matching at ${basePath}`, () => {
    let demo: LiveDemo;

    test.beforeAll(async () => {
      test.setTimeout(65_000);
      demo = await startLiveServer({
        entry: "examples/yvee-bun/server.ts",
        basePath,
        portEnv: "YVEE_BUN_PORT",
        basePathEnv: "YVEE_BUN_BASE_PATH",
        startupPath: "/",
        startupTimeoutMs: 60_000,
      });
    });

    test.afterAll(async () => { await demo?.close(); });

    test("loads accepted slash aliases, rejects excess and internal slashes, and replays history", async ({ page }) => {
      for (const suffix of ["/features", "/features/", "/features//"]) {
        const response = await page.goto(demo.url(suffix));
        expect(response?.status(), suffix).toBe(200);
        await expect(page.locator("h1")).toHaveText("Features route");
      }

      for (const suffix of ["/features///", "/features//details"]) {
        const response = await page.goto(demo.url(suffix));
        expect(response?.status(), suffix).toBe(404);
        await expect(page.locator("h1")).toHaveText("Page not found");
      }

      const networkPathResponse = await page.goto(demo.url("//features"));
      expect(networkPathResponse?.status()).toBe(404);
      await expect(page.locator("h1")).toHaveText("Page not found");

      await page.goto(demo.url("/"));
      await expect(page.locator("h1")).toHaveText("Home route");
      const link = page.getByRole("link", { name: "Open the features route" });
      if (basePath !== "/") await link.evaluate((node, base) => node.setAttribute("href", `${base}/features`), basePath);
      await link.click();
      await expect(page.locator("h1")).toHaveText("Features route");
      await expect(page).toHaveURL(demo.url("/features"));
      await page.goBack();
      await expect(page.locator("h1")).toHaveText("Home route");
      await page.goForward();
      await expect(page.locator("h1")).toHaveText("Features route");
      await expect(page).toHaveURL(demo.url("/features"));
    });
  });
}
