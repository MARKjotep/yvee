import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startLiveServer, type LiveDemo } from "../harness/live-server";

const describe = test.describe;

const origin = "https://field-notes.example.test";
const mounts = ["/", "/journal"] as const;
const content = {
  "/": {
    status: 200,
    title: "Yvee Field Notes",
    ogTitle: "Fallback marker title",
    description: "A small example of route-owned SEO metadata with Yvee.",
    image: "/assets/field-notes.svg",
    robots: "index,follow",
  },
  "/articles/glasshouse-morning": {
    status: 200,
    title: "A Morning in the Glasshouse",
    description: "Notes on light, seedlings, and a quiet morning in the glasshouse.",
    canonical: "/articles/glasshouse-morning",
    image: "/assets/greenhouse.svg",
    robots: "index,follow",
  },
  "/articles/winter-seeds": {
    status: 200,
    title: "Saving Seeds for Winter",
    description: "A practical guide to drying and storing seeds through winter.",
    canonical: "/articles/winter-seeds",
    image: "/assets/field-notes.svg",
    robots: "noindex",
  },
  "/products/seed-kit": {
    status: 200,
    title: "Starter Seed Kit · Field Notes",
    description: "A small collection of easy-to-grow seeds for a first garden.",
    canonical: "/products/seed-kit",
    image: "/assets/seed-saving.svg",
    robots: "index,follow",
  },
  "/guides?sort=popular&campaign=spring": {
    status: 200,
    title: "Growing Guides · Field Notes",
    description: "Browse practical growing and seed-saving guides.",
    canonical: "/guides",
    image: "/assets/field-notes.svg",
    robots: "index,follow",
  },
  "/articles/unknown-slug": { status: 404, title: "Article not found · Field Notes", robots: "noindex" },
  "/products/unknown-slug": { status: 404, title: "Article not found · Field Notes", robots: "noindex" },
  "/not-registered": { status: 404, title: "Article not found · Field Notes", robots: "noindex" },
} as const;

function mounted(base: string, path: string): string {
  const pathname = path.startsWith("/") ? path : `/${path}`;
  return `${base === "/" ? "" : base}${pathname}` || "/";
}

function values(html: string, selector: string): string[] {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...html.matchAll(new RegExp(`<${escaped}\\b([^>]*)>`, "gi"))];
  return matches.map((match) => {
    const attrs = match[1] ?? "";
    const key = selector === "title" ? "" : selector === "link" ? "href" : "content";
    if (selector === "title") return (html.match(/<title[^>]*>(.*?)<\/title>/is)?.[1] ?? "").replace(/<[^>]+>/g, "");
    const attr = attrs.match(new RegExp(`\\b${key}=["']([^"']*)["']`, "i"));
    return attr?.[1] ?? "";
  });
}

function metaValues(html: string, key: string): string[] {
  return [...html.matchAll(/<meta\b([^>]*)>/gi)].flatMap((match) => {
    const attrs = match[1] ?? "";
    const name = attrs.match(/\b(?:name|property)=["']([^"']*)["']/i)?.[1];
    if (name?.toLowerCase() !== key.toLowerCase()) return [];
    const contentValue = attrs.match(/\bcontent=["']([^"']*)["']/i)?.[1];
    return contentValue === undefined ? [] : [contentValue];
  });
}

function expectRawSeo(html: string, base: string, path: string, expected: (typeof content)[keyof typeof content]) {
  expect(values(html, "title")).toEqual([expected.title]);
  expect(html).toContain(expected.title);
  expect(html).toContain("<body");
  const canonical = metaValues(html, "og:url");
  if ("canonical" in expected) {
    const expectedUrl = `${origin}${mounted(base, expected.canonical)}`;
    expect(values(html, "link").filter((_, index) => {
      const link = [...html.matchAll(/<link\b([^>]*)>/gi)][index]?.[1] ?? "";
      return /\brel=["']canonical["']/i.test(link);
    })).toEqual([expectedUrl]);
    expect(canonical).toEqual([expectedUrl]);
  } else {
    expect(canonical).toEqual([]);
  }
  if ("description" in expected) {
    expect(metaValues(html, "description")).toEqual([expected.description]);
    expect(metaValues(html, "og:description")).toEqual([expected.description]);
    expect(metaValues(html, "og:title")).toEqual(["ogTitle" in expected ? expected.ogTitle : expected.title]);
    expect(metaValues(html, "og:image")).toEqual([`${origin}${mounted(base, expected.image)}`]);
  }
  expect(metaValues(html, "robots")).toEqual([expected.robots]);
  expect(html).not.toContain("127.0.0.1");
  if (path.includes("?")) expect(canonical[0]).not.toContain("?");
}

for (const basePath of mounts) {
  describe(`standalone SEO server at ${basePath}`, () => {
    let demo: LiveDemo;

    test.beforeAll(async () => {
      test.setTimeout(65_000);
      demo = await startLiveServer({
        entry: "examples/seo/server.ts",
        basePath,
        portEnv: "YVEE_SEO_PORT",
        basePathEnv: "YVEE_SEO_BASE_PATH",
        publicOrigin: origin,
        startupPath: "/",
        startupTimeoutMs: 60_000,
      });
    });

    test.afterAll(async () => {
      await demo?.close();
    });

    test("renders authoritative SEO before JavaScript and hydrates navigation in-browser", async ({ page }) => {
      for (const [path, expected] of Object.entries(content)) {
        const response = await page.request.get(demo.url(path));
        expect(response.status(), path).toBe(expected.status);
        expect(response.headers()["content-type"], path).toContain("text/html");
        const html = await response.text();
        expectRawSeo(html, basePath, path, expected);
      }

      const uncaught: string[] = [];
      const badModules: string[] = [];
      page.on("pageerror", (error) => uncaught.push(error.message));
      page.on("response", (response) => {
        if (/\.js(?:\?|$)/.test(response.url()) && !response.ok()) {
          badModules.push(`${response.status()} ${response.url()}`);
        }
      });

      const article = "/articles/glasshouse-morning";
      const checkHead = async (path: keyof typeof content) => {
        const expected = content[path];
        await expect(page).toHaveTitle(expected.title);
        if ("description" in expected) {
          await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", expected.description);
          await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "ogTitle" in expected ? expected.ogTitle : expected.title);
          await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", expected.description);
          await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${origin}${mounted(basePath, expected.image)}`);
        }
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", expected.robots);
        await expect(page.locator('link[rel="canonical"]')).toHaveCount("canonical" in expected ? 1 : 0);
        await expect(page.locator('meta[name="description"]')).toHaveCount("description" in expected ? 1 : 0);
        if ("canonical" in expected) {
          const canonical = `${origin}${mounted(basePath, expected.canonical)}`;
          await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
          await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
        } else {
          await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
        }
      };
      await page.goto(demo.url(article));
      await expect(page.locator("main h1")).toHaveText("A Morning in the Glasshouse");
      await checkHead("/articles/glasshouse-morning");
      await page.locator("[data-next-article='winter-seeds']").click();
      await expect(page).toHaveURL(new RegExp(`${mounted(basePath, "/articles/winter-seeds")}$`));
      await expect(page.locator("main h1")).toHaveText("Saving Seeds for Winter");
      await checkHead("/articles/winter-seeds");
      await page.goBack();
      await expect(page.locator("main h1")).toHaveText("A Morning in the Glasshouse");
      await checkHead("/articles/glasshouse-morning");
      await page.goForward();
      await expect(page.locator("main h1")).toHaveText("Saving Seeds for Winter");
      await checkHead("/articles/winter-seeds");

      await page.goto(demo.url("/"));
      await checkHead("/");
      await page.locator('a[href$="/products/seed-kit"]').click();
      await expect(page.locator("main h1")).toHaveText("Starter Seed Kit");
      await checkHead("/products/seed-kit");
      await page.locator('a[href$="/guides"]').click();
      await expect(page.locator("main h1")).toHaveText("Growing Guides");
      await checkHead("/guides?sort=popular&campaign=spring");
      await page.reload();
      await expect(page.locator("main h1")).toHaveText("Growing Guides");
      await checkHead("/guides?sort=popular&campaign=spring");

      const allLinks = await page.locator("a[href]").evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
      for (const link of allLinks.filter((href) => new URL(href).origin === new URL(demo.url("/")).origin)) {
        expect(new URL(link).pathname).toMatch(basePath === "/" ? /^\// : new RegExp(`^${basePath}(?:/|$)`));
      }
      expect(await page.locator('link[rel="canonical"]').count()).toBe(1);
      expect(await page.locator('meta[name="description"]').count()).toBe(1);
      expect(uncaught).toEqual([]);
      expect(badModules).toEqual([]);
    });
  });
}

describe("standalone SEO public-origin configuration", () => {
  test("fails startup when the required public origin is missing", async () => {
    const config = fileURLToPath(new URL("../../../examples/seo/client-config.ts", import.meta.url));
    const childEnv = { ...process.env };
    delete childEnv.YVEE_PUBLIC_ORIGIN;
    const result = spawnSync(process.execPath, ["-e", `await import(${JSON.stringify(config)})`], {
      cwd: process.cwd(),
      env: childEnv,
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain("Set YVEE_PUBLIC_ORIGIN");
  });
});
