import assert from "node:assert/strict";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "@playwright/test";
import { fixture, shared } from "./fixture";
import { observedBuild, readGraph, sha, sizes } from "./audit";

type Asset = { file: string; sha256: string };
export type Mode = "split" | "mirrored-universal";

export async function readGeneration(output: string, mode: Mode, base: string) {
  const dir = mode === "split" ? output : dirname(await realpath(output));
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as {
    base: string; browserEntry?: string; serverEntry?: string; assets: Record<string, Asset>;
  };
  assert.equal(manifest.base, base);
  const prefix = base === "/" ? "" : base;
  const entry = manifest.browserEntry ?? prefix + "/index.js";
  const assets = new Map<string, Buffer>();
  const hashes: Record<string,string> = {};
  for (const [url, asset] of Object.entries(manifest.assets).sort(([a], [b]) => a.localeCompare(b))) {
    assert.ok(resolve(dir, asset.file).startsWith(join(dir, "public") + sep));
    assert.ok(url.startsWith(prefix + "/") && /\.(css|js)$/.test(url));
    const bytes = await readFile(join(dir, asset.file));
    assert.equal(sha(bytes), asset.sha256);
    assets.set(url, bytes);
    hashes[url] = asset.sha256;
  }
  assert.ok(assets.has(entry));
  const renderer = join(dir, manifest.serverEntry ?? "public/index.js");
  const server = manifest.serverEntry ? [await readFile(renderer)] : [];
  return { entry, prefix, assets, renderer, manifest, server, hashes: { assets: hashes, server: server.map(sha) } };
}

async function coldRoute(browser: Browser, generation: Awaited<ReturnType<typeof readGeneration>>) {
  const { entry, assets, prefix } = generation;
  const renderer = (await import(pathToFileURL(generation.renderer).href)).default;
  const path = prefix + "/nested/deep";
  const { html, status } = await renderer.withStatus({ url: "http://127.0.0.1" + path, signal: new AbortController().signal });
  assert.equal(status, 200);
  assert.ok(html.includes("First region") && html.includes(entry), "SSR did not render the requested view");
  const requests: string[] = [];
  const http = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(req) {
    const url = new URL(req.url).pathname;
    if (url === path) return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    const bytes = assets.get(url);
    if (!bytes) return new Response(null, { status: 404 });
    requests.push(url);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": url.endsWith(".js") ? "text/javascript" : "text/css" } });
  } });
  const origin = http.url.origin;
  const errors: string[] = [];
  const context = await browser.newContext({ serviceWorkers: "block" }).catch(async error => {
    await http.stop(true);
    throw error;
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (!response.ok()) errors.push(response.status() + " " + response.url()); });
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { errors.push("Off-origin request"); await route.abort(); return; }
      if (url.pathname === entry) await gate;
      await route.continue();
    });
    await page.goto(origin + path, { waitUntil: "commit" });
    const button = page.getByRole("button", { name: "Count: 0" });
    const original = await button.elementHandle();
    release();
    await page.locator('body[data-yvee-ready="true"]').waitFor();
    assert.ok(await button.evaluate((el, initial) => el === initial, original), "SSR button replaced during hydration");
    assert.equal(await page.title(), "Packed route");
    assert.deepEqual(await page.locator("li").allTextContents(), ["one", "two"]);
    assert.equal(await page.locator(".probe").evaluate(el => getComputedStyle(el).color), "rgb(21, 72, 108)");
    assert.equal(await page.locator("body").evaluate(el => getComputedStyle(el).margin), "0px");
    await button.click();
    await page.getByRole("button", { name: "Count: 1" }).waitFor();
    const cold = [...new Set(requests)].sort();
    assert.ok(cold.includes(entry) && cold.filter(u => u.endsWith(".js")).length >= 2, "Expected entry plus first lazy view");
    assert.equal(cold.filter(u => u.endsWith(".css")).length, 2, "Missing base or page stylesheet");
    await page.getByRole("link", { name: "Switch region" }).click();
    await page.getByRole("heading", { name: "Second region" }).waitFor();
    await page.getByRole("button", { name: "Count: 1" }).waitFor();
    const next = [...new Set(requests)].filter(url => !cold.includes(url)).sort();
    assert.ok(next.some(url => url.endsWith(".js")), "Expected a separate guarded region import");
    assert.deepEqual(errors, []);
    return { cold, next, html: sizes([Buffer.from(html)]) };
  } finally {
    release();
    try { await context.close(); } finally { await http.stop(true); }
  }
}

// Use only a fresh, isolated, installed consumer directory.
export async function prepareApp(app: string, mode: Mode, repeat = false) {
  const files = fixture(mode);
  for (const [name, source] of Object.entries(files)) {
    const path = join(app, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, source, { flag: repeat ? "w" : "wx" });
  }
  return sha(JSON.stringify(files));
}

export async function buildApp(app: string, mode: Mode, base: string) {
  const cli = join(app, "node_modules/.bin/yvee");
  const normal = Bun.spawnSync([cli, "build", "--base", base], { cwd: app, stdout: "pipe", stderr: "pipe" });
  assert.equal(normal.exitCode, 0, normal.stderr.toString());
  return readGeneration(normal.stdout.toString().trim(), mode, base);
}

export async function measureApps(app: string) {
  const browser = await chromium.launch({ args: ["--disable-background-networking"] });
  try {
    const rows = [];
    const cli = join(app, "node_modules/.bin/yvee");
    for (const mode of ["split", "mirrored-universal"] as const) {
      const fixtureSha256 = await prepareApp(app, mode, mode === "mirrored-universal");
      for (const base of ["/", "/portal"]) {
        const args = ["build", "--base", base];
        const first = await buildApp(app, mode, base);
        const before = await coldRoute(browser, first);
        const dest = join(app, mode + (base === "/" ? "-root" : "-portal"));
        const output = observedBuild(app, await realpath(cli), args, dest);
        const second = await readGeneration(output, mode, base);
        assert.deepEqual(first.hashes, second.hashes, "Metafile repeat changed installed CLI output");
        const after = await coldRoute(browser, second);
        assert.deepEqual(before, after, "First route receipt was not repeatable");
        const graph = await readGraph(dest + ".browser.json");
        const serverGraph = mode === "split" ? await readGraph(dest + ".bun.json") : [];
        assert.ok(graph.some(o => o.inputs.some(i => i.file.startsWith("node_modules/yvee/dist/") && i.bytes > 0)));
        const { assets, entry } = first;
        const outputs = [...assets.keys()].sort();
        const summarize = (urls: string[], extension: string) => sizes(urls.filter(u => u.endsWith(extension)).map(u => assets.get(u)!));
        const row = {
          mode, base, fixtureSha256,
          entry, entryJs: sizes([assets.get(entry)!]), firstJs: summarize(before.cold, ".js"),
          firstCss: summarize(before.cold, ".css"), firstHtml: before.html, nextRegionJs: summarize(before.next, ".js"),
          allPublicJs: summarize(outputs, ".js"), privateServerJs: sizes(first.server),
          firstUrls: before.cold, nextUrls: before.next, hashes: first.hashes, graph, serverGraph,
        };
        rows.push(row);
        console.log(mode, base, "first usable JS", row.firstJs, "CSS", row.firstCss);
      }
    }
    return { version: browser.version(), sharedSha256: sha(JSON.stringify(shared)), repeats: 2, rows };
  } finally { await browser.close(); }
}
