import { parseNpmPack } from "./npm-pack-json";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, firefox, webkit } from "@playwright/test";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-sw-"));
const build = join(scratch, "build"), pack = join(scratch, "pack"), consumer = join(scratch, "consumer"), cache = join(scratch, "cache");
let server: ReturnType<typeof Bun.serve> | undefined;
function run(command: string, args: string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.stdout}`);
  return result.stdout;
}
try {
  await Promise.all([build, pack, consumer, cache].map(path => mkdir(path)));
  for (const path of ["package.json", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json", "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli"]) {
    await cp(join(root, path), join(build, path), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
  run("bun", ["run", "build"], build);
  const packed = parseNpmPack(run("npm", ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", pack, "--cache", cache], build)) as Array<{ filename: string }>;
  await writeFile(join(consumer, "package.json"), '{"name":"sw-fixture","private":true,"type":"module"}');
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", cache, join(pack, packed[0]!.filename)], consumer);
  await writeFile(join(consumer, "ssr.mjs"), `let reads = 0; Object.defineProperty(globalThis, "window", { get() { reads++; return undefined; } }); await import("yvee/service-worker"); if (reads) throw Error("import accessed window");`);
  run("bun", ["ssr.mjs"], consumer);
  await writeFile(join(consumer, "app.tsx"), `import { BrowserYvee, Page, route } from "yvee/browser";
import { registerServiceWorker } from "yvee/service-worker";
@route("/catalog/") class Home extends Page { override body() { return <main>Fixture</main>; } }
const app = new BrowserYvee({ id: "fixture", history: true }); app.register(Home); await app.mount();
Object.assign(window, { registerFixture: () => registerServiceWorker("/catalog/sw.js", { scope: "/catalog/", type: "module", updateViaCache: "none" }), disposeFixture: () => app.dispose() });`);
  await writeFile(join(consumer, "tsconfig.json"), '{"compilerOptions":{"jsx":"react-jsx","jsxImportSource":"yvee"}}');
  await writeFile(join(consumer, "ssr-render.tsx"), `import assert from "node:assert/strict";
import { Page, route, ServerYvee } from "yvee/server";
import { registerServiceWorker } from "yvee/service-worker";
class Home extends Page { override body() { return <main>SSR fixture</main>; } }
route("/")(Home); const app = new ServerYvee(); app.register(Home);
assert.match(await app.renderHTML("/"), /SSR fixture/);
assert.equal(await registerServiceWorker("/catalog/sw.js", { scope: "/catalog/" }), undefined);`);
  run("bun", ["ssr-render.tsx"], consumer);
  const worker = (version: string) => `import { serveOffline } from "yvee/service-worker"; serveOffline({cacheId:"fixture",version:${JSON.stringify(version)},assets:["/catalog/asset.txt"],fallback:"/catalog/offline.html",navigations:["/catalog/","/catalog/offline-route"]});`;
  await writeFile(join(consumer, "worker.ts"), worker("1"));
  const output = join(consumer, "public");
  const bundle = async (entry: string, name: string) => {
    const result = await Bun.build({ entrypoints: [join(consumer, entry)], target: "browser", format: "esm", outdir: output, naming: name });
    if (!result.success) throw new AggregateError(result.logs, `Failed to bundle ${entry}`);
  };
  await bundle("app.tsx", "app.js"); await bundle("worker.ts", "sw.js");
  let badVersion = false;
  let asset = "public asset";
  let httpError = false;
  server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/sibling/sw.js") return new Response("self.addEventListener('fetch', () => {});", { headers: { "content-type": "text/javascript" } });
    if (path === "/outside.txt") return new Response("outside network");
    if (path === "/catalog/offline-route" && httpError) return new Response("server error", { status: 503, headers: { "content-type": "text/html" } });
    if (path === "/catalog/sw.js") return new Response(await readFile(join(output, "sw.js")), { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
    if (path === "/catalog/app.js") return new Response(await readFile(join(output, "app.js")), { headers: { "content-type": "text/javascript" } });
    if (path === "/catalog/asset.txt") return new Response(request.method !== "GET" ? "mutation network" : request.headers.has("authorization") ? "private network" : asset, { headers: { "cache-control": "public, max-age=3600" } });
    if (path === "/catalog/offline.html") return new Response("offline fallback", { headers: { "content-type": "text/html", "cache-control": badVersion ? "private" : "public, max-age=3600" } });
    return new Response('<!doctype html><body><script type="module" src="/catalog/app.js"></script></body>', { headers: { "content-type": "text/html" } });
  } });
  const base = `http://127.0.0.1:${server.port}`;
  const selected = (process.env.YVEE_SW_BROWSERS ?? "chromium,firefox,webkit").split(",");
  // Firefox runs last because its offline simulation does not stop worker fetches.
  const engines = [["chromium", chromium], ["webkit", webkit], ["firefox", firefox]] as const;
  if (selected.some(name => !engines.some(([candidate]) => candidate === name))) throw new Error("Unknown YVEE_SW_BROWSERS engine");
  for (const [name, engine] of engines.filter(([name]) => selected.includes(name))) {
  badVersion = false; asset = "public asset"; httpError = false;
  await writeFile(join(consumer, "worker.ts"), worker("1")); await bundle("worker.ts", "sw.js");
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(`${base}/catalog/`);
    console.log(`${name}: waiting for fixture startup`);
    await page.waitForFunction(() => typeof (window as any).registerFixture === "function");
    assert.deepEqual(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope)), [], "mount must not register a worker");
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sibling/sw.js", { scope: "/sibling/" });
      await caches.open("unrelated-sibling-cache");
    });
    await page.evaluate(async () => { await (window as any).registerFixture(); await navigator.serviceWorker.ready; });
    await page.reload();
    console.log(`${name}: waiting for initial control`);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller && typeof (window as any).disposeFixture === "function");
    const prefix = `yvee-offline:${encodeURIComponent(`${base}/catalog/`)}:fixture:`;
    assert.ok((await page.evaluate(() => caches.keys())).includes(`${prefix}1`), "initial owned cache exists");
    asset = "network changed";
    assert.equal(await page.evaluate(() => fetch("/catalog/asset.txt", { credentials: "include", cache: "no-store" }).then(r => r.text())), "network changed");
    assert.equal(await page.evaluate(() => fetch("/catalog/asset.txt").then(r => r.text())), "public asset");
    assert.equal(await page.evaluate(() => fetch("/catalog/asset.txt?variant=1", { cache: "no-store" }).then(r => r.text())), "network changed", "query bypasses cache");
    assert.equal(await page.evaluate(() => fetch("/outside.txt", { cache: "no-store" }).then(r => r.text())), "outside network", "outside scope bypasses worker");
    assert.equal(await page.evaluate(() => fetch("/catalog/asset.txt", { method: "POST" }).then(r => r.text())), "mutation network", "mutations bypass cache");
    httpError = true;
    const errorResponse = await page.goto(`${base}/catalog/offline-route`);
    assert.equal(errorResponse?.status(), 503, "online HTTP errors must not use offline fallback");
    assert.equal(await page.locator("body").innerText(), "server error");
    httpError = false;
    await page.goto(`${base}/catalog/`);
    await page.waitForFunction(() => typeof (window as any).disposeFixture === "function");
    asset = "public asset";
    assert.equal(await page.evaluate(() => fetch("/catalog/asset.txt", { headers: { authorization: "Bearer test" }, cache: "no-store" }).then(r => r.text())), "private network");
    await page.evaluate(() => (window as any).disposeFixture());
    assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration("/catalog/"))?.active), true, "unmount must retain registration");
    badVersion = true;
    await writeFile(join(consumer, "worker.ts"), worker("2")); await bundle("worker.ts", "sw.js");
    const update = await page.evaluate(async () => {
      const registration = (await navigator.serviceWorker.getRegistration("/catalog/"))!;
      const old = registration.active;
      const failed = new Promise<boolean>(resolve => {
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing!;
          installing.addEventListener("statechange", () => { if (installing.state === "redundant") resolve(true); });
        }, { once: true });
        setTimeout(() => resolve(false), 10000);
      });
      await registration.update();
      return { failed: await failed, retained: registration.active === old };
    });
    assert.deepEqual(update, { failed: true, retained: true }, "failed installation must retain active version");
    badVersion = false; asset = "updated asset";
    await writeFile(join(consumer, "worker.ts"), worker("3")); await bundle("worker.ts", "sw.js");
    const installed = await page.evaluate(async () => {
      const registration = (await navigator.serviceWorker.getRegistration("/catalog/"))!;
      const done = new Promise<boolean>(resolve => {
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing!;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") resolve(true);
            if (installing.state === "redundant") resolve(false);
          });
        }, { once: true });
        setTimeout(() => resolve(false), 15000);
      });
      await registration.update(); return done;
    });
    assert.equal(installed, true, "updated version installs");
    // The existing controlled page keeps the update waiting. Closing it allows activation.
    await page.close();
    const next = await context.newPage();
    next.setDefaultTimeout(12000);
    await next.goto(`${base}/catalog/`);
    console.log(`${name}: waiting for update activation`);
    await next.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.getRegistration("/catalog/");
      return !!registration?.active && !registration.waiting && !registration.installing;
    }, null, { timeout: 12000 });
    await next.reload();
    console.log(`${name}: waiting for updated control`);
    await next.waitForFunction(() => !!navigator.serviceWorker.controller);
    const inventory = await next.evaluate(async () => ({
      caches: await caches.keys(),
      scopes: (await navigator.serviceWorker.getRegistrations()).map(r => new URL(r.scope).pathname),
    }));
    assert.ok(inventory.caches.includes(`${prefix}3`), "new owned cache exists");
    assert.ok(!inventory.caches.includes(`${prefix}1`), "old owned cache was purged");
    assert.ok(inventory.caches.includes("unrelated-sibling-cache"), "sibling cache survives activation");
    assert.ok(inventory.scopes.includes("/sibling/"), "sibling registration survives activation");
    await context.setOffline(true);
    // Firefox does not apply context offline mode to service worker fetches.
    if (name === "firefox") server.stop(true);
    assert.equal(await next.evaluate(() => fetch("/catalog/asset.txt", { credentials: "omit" }).then(r => r.text())), "updated asset");
    await next.goto(`${base}/catalog/offline-route`);
    assert.equal(await next.locator("body").innerText(), "offline fallback");
    console.log(`Packed service worker: SSR, lifecycle, bypass, cache ownership, update and offline checks passed (${name} ${browser.version()}).`);
    await context.close();
  } finally { await browser.close(); }
  }
} finally { server?.stop(true); await rm(scratch, { recursive: true, force: true }); }
