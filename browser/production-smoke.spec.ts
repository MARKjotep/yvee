import { expect, test } from "@playwright/test";

const basePath = process.env.YVEE_BUN_BASE_PATH && process.env.YVEE_BUN_BASE_PATH !== "/"
  ? `/${process.env.YVEE_BUN_BASE_PATH.split("/").filter(Boolean).join("/")}`
  : "";
const appPath = (path: string) => `${basePath}${path}`;

test("route content animates on navigation and honors reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(appPath("/"));
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await page.getByRole("link", { name: "Open the features route" }).click();
  const features = page.locator(".features-card");
  await expect(features).toBeVisible();
  await expect(features).toHaveCSS("animation-name", "route-enter");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("link", { name: "Return home" }).click();
  await expect(page.locator(".home-card")).toHaveCSS("animation-name", "none");
});

test("home stays faded while the next route loads", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(appPath("/"));
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");

  let release!: () => void;
  const loading = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/styles/features.css", async route => {
    await loading;
    await route.continue();
  });
  try {
    await page.getByRole("link", { name: "Open the features route" }).click();
    await expect(page.locator(".home-card")).toHaveCSS("opacity", "0");
  } finally {
    release();
  }
  await expect(page.locator(".features-card")).toBeVisible();
});

test("production task list hydrates and responds to interaction", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const cssResponsePromise = page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === appPath("/styles/shared.css"),
  );
  const response = await page.goto(appPath("/tasks"));

  expect(response?.status()).toBe(200);
  const cssResponse = await cssResponsePromise;
  expect(cssResponse.status()).toBe(200);
  expect(cssResponse.headers()["content-type"]).toContain("text/css");
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page.getByRole("heading", { name: "Task list" })).toBeVisible();
  await expect(page.getByText("Prepare release notes")).toBeVisible();
  const complete = page.getByRole("button", { name: "Mark complete" });
  await complete.click();
  await expect(page.getByRole("button", { name: "Completed" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("production route matrix serves SSR, dashboard data, and a split route chunk", async ({ page, request }) => {
  const chunkResponses: Array<{ url: string; status: number }> = [];
  page.on("response", (response) => {
    if (/\/client\/(?!index\.js$)[^/]+\.js(?:\?|$)/.test(response.url()))
      chunkResponses.push({ url: response.url(), status: response.status() });
  });

  const matrix = [
    { path: "/tasks", text: "Review route changes" },
    { path: "/dashboard?tab=analytics%2Foverview", text: "Top routes" },
    { path: "/metadata", text: "One request, two runtimes." },
  ];

  for (const route of matrix) {
    const response = await request.get(appPath(route.path));
    expect(response.status(), route.path).toBe(200);
    expect(await response.text(), route.path).toContain(route.text);
  }

  const response = await page.goto(appPath(matrix[1]!.path));
  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page.getByRole("heading", { name: "Top routes" })).toBeVisible();
  await expect.poll(() => chunkResponses.length).toBeGreaterThan(0);
  expect(chunkResponses.some(({ url, status }) =>
    status === 200 && new URL(url).pathname.startsWith(appPath("/client/")),
  )).toBe(true);
});

test("mounted navigation keeps route styles and the SSR data request under the app base", async ({ page }) => {
  await page.goto(appPath("/"));
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const metadata = page.waitForResponse((response) =>
    response.request().method() === "POST" &&
    new URL(response.url()).pathname === appPath("/api/ssr-payload"),
  );
  await nav.getByRole("link", { name: "SSR data" }).click();
  await expect(page.getByRole("heading", { name: "One request, two runtimes." })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(appPath("/metadata"));
  expect((await metadata).status()).toBe(200);
  const styles = (path: string) => page.locator(`link[rel="stylesheet"][href="${appPath(path)}"]`);
  await expect(styles("/styles/shared.css")).toHaveCount(1);
  await expect(styles("/styles/metadata.css")).toHaveCount(1);
  await nav.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home route" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(appPath("/"));
  await expect(styles("/styles/metadata.css")).toHaveCount(0);
});
