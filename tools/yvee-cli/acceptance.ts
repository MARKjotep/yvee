import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, firefox, webkit } from "@playwright/test";
import type { Manifest } from "./build";

const tarball = process.argv[2];
if (!tarball) throw new Error("Usage: bun tools/yvee-cli/acceptance.ts <baseline-tarball>");
const exact = resolve(tarball);
const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const digest = hash(await readFile(exact));
if (process.env.YVEE_TARBALL_SHA256) assert.equal(digest, process.env.YVEE_TARBALL_SHA256);
const engines = { chromium, firefox, webkit };
const selected = (process.env.YVEE_CLI_BROWSERS ?? "chromium").split(",").map(name => {
  if (!Object.hasOwn(engines, name)) throw new Error("Unknown browser: " + name);
  return [name, engines[name as keyof typeof engines]] as const;
});
const temp = await realpath(await mkdtemp(join(tmpdir(), "yvee-cli-accept-")));
const app = join(temp, "consumer"), cli = join(import.meta.dir, "cli.ts");
function command(exe: string, args: string[], cwd = temp) {
  const r = spawnSync(exe, args, { encoding: "utf8", cwd, env: process.env });
  if (r.error) throw r.error;
  return r;
}
function build(args: string[], expectSuccess = true) {
  const r = command(process.execPath, [cli, "build", "--root", app, ...args]);
  if (expectSuccess) { assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); }
  assert.notEqual(r.status, 0); assert.equal(r.stdout.trim(), ""); assert.ok(r.stderr.trim()); return "";
}
async function generation(path: string) {
  const manifest: Manifest = JSON.parse(await readFile(join(path, "manifest.json"), "utf8"));
  assert.equal(manifest.version, 1);
  assert.equal(manifest.cssMode, "file");
  assert.equal(manifest.stylesheets.length, 2);
  for (const name of ["style.css", "deep.css"]) {
    const href = manifest.stylesheets.find(url => url.endsWith("/" + name));
    assert.ok(href);
    assert.deepEqual(await readFile(join(path, manifest.assets[href]!.file)), await readFile(join(app, name)));
  }
  assert.ok(manifest.assets[manifest.browserEntry]);
  const files: Record<string, string> = {};
  for (const [url, asset] of Object.entries(manifest.assets)) {
    const bytes = await readFile(join(path, asset.file));
    assert.equal(hash(bytes), asset.sha256);
    assert.equal(asset.immutable, true);
    assert.ok(!bytes.includes(Buffer.from("YVEE_SERVER_ONLY_SENTINEL")));
    assert.ok(!bytes.includes(Buffer.from("@xyrah/oven")));
    assert.ok(!url.endsWith(".map"));
    files[asset.file] = hash(bytes);
  }
  const server = await readFile(join(path, manifest.serverEntry));
  assert.ok(server.includes(Buffer.from("YVEE_SERVER_ONLY_SENTINEL")));
  assert.ok(!server.includes(Buffer.from("@xyrah/oven")));
  files[manifest.serverEntry] = hash(server);
  return { manifest, files };
}
async function serve(path: string, m: Manifest) {
  const proc = Bun.spawn([process.execPath, join(path, m.serverEntry)], { cwd: temp, env: { ...process.env, PORT: "0" }, stdout: "pipe", stderr: "pipe" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const reader = proc.stdout.getReader();
    const text = new TextDecoder();
    let address = "";
    const ready = async () => {
      let buf = "";
      for (;;) {
        const line = await reader.read();
        if (line.done) throw new Error("Server exited: " + await new Response(proc.stderr).text());
        buf += text.decode(line.value, { stream: true });
        const match = /YVEE_SERVER_ONLY_SENTINEL (http:\/\/[^\s]+)\s/.exec(buf);
        if (match) { address = new URL(match[1]!).origin; break; }
      }
    };
    await Promise.race([ready(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Server startup timeout")), 15000); })]);
    if (timer) clearTimeout(timer);
    const mount = m.base === "/" ? "" : m.base;
    const deep = address + mount + "/deep/item";
    const first = await fetch(deep);
    assert.equal(first.status, 200);
    const html = await first.text();
    const deepCSS = m.stylesheets.find(url => url.endsWith("/deep.css"))!;
    const globalCSS = m.stylesheets.find(url => url.endsWith("/style.css"))!;
    assert.match(html, /Deep link/); assert.ok(html.includes(m.browserEntry));
    for (const href of [globalCSS, deepCSS]) assert.ok(html.includes(href), "SSR must link " + href);
    for (const suffix of ["/unknown-route", "/assets/not-built.js", "/manifest.json", "/server/entry.js"]) {
      assert.equal((await fetch(address + mount + suffix)).status, 404, suffix);
    }
    for (const [url, asset] of Object.entries(m.assets)) {
      const res = await fetch(address + url);
      assert.equal(res.status, 200); assert.match(res.headers.get("cache-control") ?? "", /immutable/);
      assert.equal(hash(new Uint8Array(await res.arrayBuffer())), asset.sha256);
    }
    for (const [name, engine] of selected) {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage();
        const errors: string[] = [], afterClick: string[] = [];
        page.on("pageerror", e => errors.push(String(e)));
        let release!: () => void;
        const gate = new Promise<void>(resolve => { release = resolve; });
        await page.route(address + m.browserEntry, async route => { await gate; await route.continue(); });
        await page.goto(deep, { waitUntil: "commit" });
        const button = page.getByRole("button", { name: "Count: 0" });
        try { await button.waitFor(); await button.evaluate(el => { (window as any).__ssrButton = el; }); } finally { release(); }
        await page.locator('body[data-yvee-ready="true"]').waitFor();
        assert.equal(await button.evaluate(el => (window as any).__ssrButton === el), true, "SSR button was not adopted");
        await button.click(); await page.getByRole("button", { name: "Count: 1" }).waitFor();
        assert.equal(await page.locator(".proof").evaluate(el => getComputedStyle(el).color), "rgb(21, 72, 108)");
        assert.equal(await page.locator(".proof").evaluate(el => getComputedStyle(el).getPropertyValue("--deep-stylesheet-verified").trim()), "loaded");
        page.on("response", res => { if (res.ok()) afterClick.push(new URL(res.url()).pathname); });
        await page.getByRole("link", { name: "Lazy route" }).click();
        await page.getByRole("heading", { name: "Lazy view ready" }).waitFor();
        assert.equal(new URL(page.url()).pathname, mount + "/lazy");
        await page.locator('link[rel="stylesheet"][href="'+deepCSS+'"]').waitFor({ state: "detached" });
        assert.equal(await page.locator('link[rel="stylesheet"][href="'+globalCSS+'"]').count(), 1);
        assert.ok(afterClick.some(u => !!m.assets[u] && u.endsWith(".js") && u !== m.browserEntry), JSON.stringify(afterClick));
        assert.deepEqual(errors, []);
        console.log(name + " " + browser.version() + " at " + m.base + ": SSR, hydration, CSS, lazy navigation and mapped assets passed.");
      } finally { await browser.close(); }
    }
  } finally { if (timer) clearTimeout(timer); proc.kill(); await proc.exited; }
}
try {
  await cp(join(import.meta.dir, "fixture"), app, { recursive: true });
  const install = command(process.execPath, ["add", "--offline", "--ignore-scripts", exact], app);
  assert.equal(install.status, 0, install.stderr);
  for (const sub of ["browser", "server", "jsx-runtime"]) assert.ok(Bun.resolveSync("yvee/" + sub, app).startsWith(join(app, "node_modules", "yvee") + "/"));
  await assert.rejects(stat(join(app, "node_modules", "@xyrah", "oven")), { code: "ENOENT" });
  console.log("Bun " + Bun.version + "; tarball sha256 " + digest);
  const help = command(process.execPath, [cli, "--help"]); assert.equal(help.status, 0); assert.match(help.stdout, /yvee build/);
  const first = build([]), nested = build(["--base", "/portal"]), repeat = build(["--base", "/portal"]);
  const a = await generation(first), b = await generation(nested);
  assert.equal(a.manifest.base, "/"); assert.equal(b.manifest.base, "/portal");
  assert.deepEqual(await generation(repeat), b);
  const builds = join(app, ".yvee", "builds"), before = (await readdir(builds)).sort();
  for (const value of ["relative", "/../bad", "/a?b", "/%2e%2e"]) build(["--base", value], false);
  const configPath = join(app, "yvee.config.json");
  const configSource = await readFile(configPath, "utf8"), config = JSON.parse(configSource);
  const outside = join(temp, "outside.ts");
  await writeFile(outside, "export {};");
  await symlink(outside, join(app, "outside-link.ts"));
  try {
    for (const browserEntry of [outside, "../outside.ts", "outside-link.ts", "missing.ts"]) {
      await writeFile(configPath, JSON.stringify({ ...config, browserEntry }));
      build([], false);
    }
  } finally { await writeFile(configPath, configSource); }
  assert.deepEqual((await readdir(builds)).sort(), before);
  for (const name of ["browser.ts", "server.ts"]) {
    const path = join(app, name), original = await readFile(path);
    await writeFile(path, 'import "./nonexistent-build-dependency";');
    try { build([], false); } finally { await writeFile(path, original); }
    assert.deepEqual((await readdir(builds)).sort(), before);
  }
  await serve(first, a.manifest); await serve(nested, b.manifest);
  console.log("PASS: exact packed consumer, distinct targets, reproducibility, failure isolation, root and nested mounts.");
} finally {
  if (process.env.YVEE_CLI_KEEP_FIXTURE === "1") console.log("Fixture: " + temp);
  else await rm(temp, { recursive: true, force: true });
}
