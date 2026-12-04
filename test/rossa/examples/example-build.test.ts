import { afterAll, describe, expect, it } from "bun:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildBrowserClient } from "../../../examples/shared/build-browser-client";
import { buildClient as buildAnalyticsClient } from "../../../examples/site-analytics/build-client";

const repo = resolve(import.meta.dir, "../../..");
const tempDirectories: string[] = [];

async function outputDirectory(prefix: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  tempDirectories.push(directory);
  return directory;
}

async function buildExample(
  app: "yvee-bun" | "seo",
  basePath: string,
) {
  const appDirectory = join(repo, "examples", app);
  const out = await outputDirectory(`yvee-${app}-build-`);
  const origin = "https://compat.example.test";
  const result = await buildBrowserClient({
    appDirectory,
    out,
    entryName: "index.js",
    minify: app === "seo"
      ? { identifiers: true, whitespace: true, syntax: true }
      : { identifiers: false, whitespace: false, syntax: false },
    development: app === "yvee-bun",
    define: app === "seo"
      ? {
          "process.env.YVEE_SEO_BASE_PATH": basePath,
          "process.env.YVEE_PUBLIC_ORIGIN": origin,
        }
      : {
          "process.env.YVEE_BUN_BASE_PATH": basePath,
          "process.env.YVEE_PUBLIC_ORIGIN": origin,
        },
  });
  expect(result.success, result.logs.map(log => log.message).join("\n")).toBe(true);
  const entry = result.outputs.find(
    output => output.kind === "entry-point" && output.path.endsWith("/index.js"),
  );
  expect(entry, `${app} must emit index.js`).toBeDefined();
  return { out, entryPath: resolve(entry!.path), basePath, origin, result };
}

async function renderInIsolatedBun(entryPath: string, requestPaths: string[]) {
  const entryUrl = pathToFileURL(entryPath).href;
  const script = `
    const module = await import(${JSON.stringify(entryUrl)});
    const renderPage = module.default;
    const paths = ${JSON.stringify(requestPaths)};
    const pages = [];
    for (const path of paths) {
      const result = await renderPage.withStatus({ url: new URL(path, "https://compat.example.test").href });
      pages.push({ status: result.status, html: result.html });
    }
    console.log(JSON.stringify({ pages, analyticsEnabled: typeof module.app?.analyticsCallback === "function" }));
  `;
  const proc = Bun.spawnSync([process.execPath, "-e", script], {
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(proc.exitCode, new TextDecoder().decode(proc.stderr)).toBe(0);
  return JSON.parse(new TextDecoder().decode(proc.stdout)) as {
    pages: Array<{ status: number; html: string }>;
    analyticsEnabled: boolean;
  };
}

async function emittedJavaScript(out: string): Promise<string> {
  const files = await readdir(out);
  return (await Promise.all(
    files.filter(file => file.endsWith(".js")).map(file => readFile(join(out, file), "utf8")),
  )).join("\n");
}

afterAll(async () => {
  await Promise.all(tempDirectories.map(directory => rm(directory, { recursive: true, force: true })));
});

for (const basePath of ["/", "/journal"]) {
  describe(`isolated example browser builds at ${basePath}`, () => {
    it("emits and SSR imports the Bun demo entry with its base configuration", async () => {
      const built = await buildExample("yvee-bun", basePath);
      expect(built.result.outputs.filter(output => output.kind === "chunk").length).toBeGreaterThan(0);
      const prefix = basePath === "/" ? "" : basePath;
      const { pages } = await renderInIsolatedBun(built.entryPath, [
        `${prefix}/`,
        `${prefix}/missing-page`,
      ]);
      const home = pages[0]!;
      const missing = pages[1]!;
      expect(home.status).toBe(200);
      expect(home.html).toContain("Yvee Bun example");
      expect(home.html).toContain(`${built.origin}${prefix}/assets/greenhouse-hero.png`);
      expect(missing.status).toBe(404);
    });

    it("emits and SSR imports the SEO entry with canonical origin and prefix", async () => {
      const built = await buildExample("seo", basePath);
      const prefix = basePath === "/" ? "" : basePath;
      const { pages } = await renderInIsolatedBun(built.entryPath, [
        `${prefix}/articles/glasshouse-morning`,
        `${prefix}/articles/not-a-real-article`,
      ]);
      const article = pages[0]!;
      const missing = pages[1]!;
      expect(article.status).toBe(200);
      expect(article.html).toContain("A Morning in the Glasshouse");
      expect(article.html).toContain(`href="${built.origin}${prefix}/articles/glasshouse-morning"`);
      expect(missing.status).toBe(404);
      expect(missing.html).toContain("Article not found");
    });

    for (const enabled of [false, true]) {
      it(`builds and imports the analytics entry with enabled=${enabled}`, async () => {
        const out = await outputDirectory("yvee-analytics-build-");
        const resultDirectory = await buildAnalyticsClient({ out, basePath, enabled });
        const entryPath = join(resultDirectory, "index.js");
        const { pages, analyticsEnabled } = await renderInIsolatedBun(entryPath, [
          `${basePath === "/" ? "" : basePath}/articles/caching`,
          `${basePath === "/" ? "" : basePath}/not-a-route`,
        ]);
        const article = pages[0]!;
        const missing = pages[1]!;
        expect(article.status).toBe(200);
        expect(article.html).toContain("Viewing the <strong>caching</strong> article");
        expect(missing.status).toBe(404);
        expect(analyticsEnabled).toBe(enabled);
        const javascript = await emittedJavaScript(out);
        for (const hostOnlyMarker of [
          "rossa",
          "@xyrah/oven",
          "bun:sqlite",
          "createPageViewCollector",
        ]) {
          expect(javascript).not.toContain(hostOnlyMarker);
        }
      });
    }
  });
}
