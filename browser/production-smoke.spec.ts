import { expect, test } from "@playwright/test";

test("production task list hydrates and responds to interaction", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/tasks");

  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page.getByRole("heading", { name: "Task list" })).toBeVisible();
  await expect(page.getByText("Prepare release notes")).toBeVisible();
  const complete = page.getByRole("button", { name: "Mark complete" });
  await complete.click();
  await expect(page.getByRole("button", { name: "Completed" })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("production route matrix serves SSR, dashboard data, and a split route chunk", async ({ page, request }) => {
  const chunkResponses: string[] = [];
  page.on("response", (response) => {
    if (/\/client\/(?!index\.js$)[^/]+\.js(?:\?|$)/.test(response.url()))
      chunkResponses.push(response.url());
  });

  const matrix = [
    { path: "/tasks", text: "Review route changes" },
    { path: "/dashboard?tab=analytics%2Foverview", text: "Top routes" },
    { path: "/metadata", text: "One request, two runtimes." },
  ];

  for (const route of matrix) {
    const response = await request.get(route.path);
    expect(response.status(), route.path).toBe(200);
    expect(await response.text(), route.path).toContain(route.text);
  }

  const response = await page.goto(matrix[1]!.path);
  expect(response?.status()).toBe(200);
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page.getByRole("heading", { name: "Top routes" })).toBeVisible();
  await expect.poll(() => chunkResponses.length).toBeGreaterThan(0);
});
