import { expect, test } from "@playwright/test";

const basePath = process.env.YVEE_BUN_BASE_PATH && process.env.YVEE_BUN_BASE_PATH !== "/"
  ? `/${process.env.YVEE_BUN_BASE_PATH.split("/").filter(Boolean).join("/")}`
  : "";
const appPath = (path: string) => `${basePath}${path}`;
const publicOrigin = process.env.YVEE_PUBLIC_ORIGIN ?? "https://example.test";

const articleCases = [
  {
    slug: "glasshouse-morning",
    title: "A Morning in the Glasshouse",
    description: "Notes on light, seedlings, and a quiet morning in the glasshouse.",
  },
  {
    slug: "winter-seeds",
    title: "Saving Seeds for Winter",
    description: "A practical guide to drying and storing seeds through winter.",
  },
] as const;

function expectSsrMetadata(html: string, article: (typeof articleCases)[number]) {
  const canonical = `${publicOrigin}${appPath(`/articles/${article.slug}`)}`;
  expect(/<title\b[^>]*>([\s\S]*?)<\/title>/.exec(html)?.[1]).toBe(article.title);
  expect(html).toContain(`name="description" content="${article.description}"`);
  expect(html).toContain(`rel="canonical" href="${canonical}"`);
  expect(html).toContain(`property="og:url" content="${canonical}"`);
  expect(html).toContain(`property="og:title" content="${article.title}"`);
  expect(html).toContain(`property="og:description" content="${article.description}"`);
  expect(html).toContain(`property="og:image" content="${publicOrigin}${appPath("/assets/greenhouse-hero.png")}"`);
  expect((html.match(/rel="canonical"/g) ?? []).length).toBe(1);
}

test("article SSR emits route-specific public SEO metadata under the configured base", async ({ request, page }) => {
  for (const article of articleCases) {
    const response = await request.get(appPath(`/articles/${article.slug}`), {
      headers: { host: "attacker.invalid" },
    });
    expect(response.status()).toBe(200);
    expectSsrMetadata(await response.text(), article);
  }

  await page.goto(appPath(`/articles/${articleCases[0].slug}`));
  await expect(page.locator("body")).toHaveAttribute("data-yvee-ready", "true");
  await expect(page).toHaveTitle(articleCases[0].title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[0].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);

  await page.locator(`[data-next-article="${articleCases[1].slug}"]`).click();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[1].slug);
  await expect(page).toHaveTitle(articleCases[1].title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[1].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[1].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[1].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[1].description);

  await page.goBack();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[0].slug);
  await expect(page).toHaveTitle(articleCases[0].title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[0].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[0].description);
});
