import { expect, test } from "@playwright/test";

test.use({ baseURL: `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}` });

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
    image: "/assets/greenhouse-hero.png",
    width: "1200",
  },
  {
    slug: "winter-seeds",
    title: "Saving Seeds for Winter",
    description: "A practical guide to drying and storing seeds through winter.",
    image: "/assets/greenhouse-hero.png?card=winter-seeds",
    width: "800",
  },
  {
    slug: "seedling-notes",
    title: "Seedling Notes",
    description: "Small notes from the greenhouse bench.",
    image: "/assets/greenhouse-hero.png",
  },
  {
    slug: "card-render-error",
    title: "Card Render Recovery",
    description: "A page whose social card lookup fails gracefully.",
    image: "/assets/greenhouse-hero.png",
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
  expect(html).toContain(`property="og:image" content="${publicOrigin}${appPath(article.image)}"`);
  expect(html).toContain(`name="twitter:image" content="${publicOrigin}${appPath(article.image)}"`);
  if ("width" in article) expect(html).toContain(`property="og:image:width" content="${article.width}"`);
  expect(html).toContain('property="og:type" content="article"');
  expect(html).toContain('property="og:locale" content="en_US"');
  expect(html).toContain('name="twitter:site" content="@yvee"');
  expect((html.match(/name="twitter:creator"/g) ?? []).length).toBe(article.slug === "glasshouse-morning" ? 1 : 0);
  if (article.slug === "glasshouse-morning") expect(html).toContain('name="twitter:creator" content="@gardener"');
  expect(html).toContain('name="theme-color"');
  expect(html).toContain('hreflang="en-US"');
  expect(html).toContain('hreflang="x-default"');
  expect((html.match(/rel="canonical"/g) ?? []).length).toBe(1);
  expect((html.match(/property="og:image"/g) ?? []).length).toBe(1);
  expect((html.match(/name="twitter:image"/g) ?? []).length).toBe(1);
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
  await expect(page.locator('meta[name="twitter:creator"]')).toHaveAttribute("content", "@gardener");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[0].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath(articleCases[0].image)}`);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", articleCases[0].width);
  await expect(page.locator('meta[name="theme-color"]:not([media])')).toHaveAttribute("content", "#eef3e7");
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute("content", "#20231d");
  await expect(page.locator('link[rel="alternate"][hreflang="en-US"]')).toHaveCount(1);
  await expect(page.locator('link[rel="alternate"][hreflang="en-US"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);

  await page.locator(`[data-next-article="${articleCases[1].slug}"]`).click();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[1].slug);
  await expect(page).toHaveTitle(articleCases[1].title);
  await expect(page.locator('meta[name="twitter:creator"]')).toHaveCount(0);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[1].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[1].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[1].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[1].description);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath(articleCases[1].image)}`);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath(articleCases[1].image)}`);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", articleCases[1].width);
  await expect(page.locator('meta[name="theme-color"]:not([media])')).toHaveAttribute("content", "#f4ead2");
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "800");
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[1].slug}`)}`);

  await page.locator(`[data-next-article="${articleCases[2].slug}"]`).click();
  await expect(page).toHaveTitle(articleCases[2].title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[2].description);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[2].title);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath(articleCases[2].image)}`);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveCount(0);
  await expect(page.locator('link[rel="alternate"][hreflang="en-US"]')).toHaveCount(1);

  await page.locator(`[data-next-article="${articleCases[3].slug}"]`).click();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[3].slug);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath("/assets/greenhouse-hero.png")}`);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveCount(0);

  await page.goBack();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[2].slug);
  await page.goBack();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[1].slug);
  await expect(page).toHaveTitle(articleCases[1].title);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${publicOrigin}${appPath(articleCases[1].image)}`);
  await page.goBack();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[0].slug);
  await expect(page).toHaveTitle(articleCases[0].title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", articleCases[0].description);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${publicOrigin}${appPath(`/articles/${articleCases[0].slug}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[0].title);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", articleCases[0].description);
  await page.goForward();
  await expect(page.locator("main[data-seo-article]")).toHaveAttribute("data-seo-article", articleCases[1].slug);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", articleCases[1].title);
});
