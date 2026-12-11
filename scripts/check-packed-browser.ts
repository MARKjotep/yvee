import { parseNpmPack } from "./npm-pack-json";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { chromium, firefox, webkit } from "@playwright/test";

const root = resolve(import.meta.dir, "..");
const requestedPort = Number(process.env.YVEE_PACKED_FIXTURE_PORT ?? 0);
if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65_535) {
  throw new Error("YVEE_PACKED_FIXTURE_PORT must be a valid TCP port.");
}
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-browser-"));
const build = join(scratch, "build");
const packDir = join(scratch, "pack");
const consumer = join(scratch, "consumer");
const cache = join(scratch, "npm-cache");
let server: ReturnType<typeof Bun.serve> | undefined;

function run(command: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  return result.stdout;
}

try {
  await Promise.all([mkdir(build), mkdir(packDir), mkdir(consumer), mkdir(cache)]);
  for (const path of ["package.json", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json", "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli"]) {
    await cp(join(root, path), join(build, path), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
  run("bun", ["run", "build"], build);

  const packed = parseNpmPack(run("npm", ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", packDir, "--cache", cache], build)) as { filename: string; files: Array<{ path: string }> }[];
  const tarball = join(packDir, packed[0]!.filename);
  await writeFile(join(consumer, "package.json"), JSON.stringify({ name: "yvee-packed-browser-consumer", private: true, type: "module" }, null, 2));
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", cache, tarball], consumer);

  const packagePath = join(consumer, "node_modules", "yvee", "package.json");
  const manifest = JSON.parse(await readFile(packagePath, "utf8")) as { exports: Record<string, { default: string }> };
  const browserTarget = manifest.exports["./browser"]?.default;
  const jsxTarget = manifest.exports["./jsx-runtime"]?.default;
  assert.equal(browserTarget, "./dist/browser.js", "browser export must target packaged dist");
  assert.equal(jsxTarget, "./dist/jsx-runtime.js", "JSX export must target packaged dist");

  const appSource = `import { BrowserYvee, Page, State, route } from "yvee/browser";
const clicks = State(0);
@route("/")
class Home extends Page {
  override body() { return <main><h1>Packed home</h1><button id="increment" on={{ click() { clicks.value++; } }}>Count: {clicks}</button><a href="/next">Next route</a></main>; }
}
@route("/next")
class Next extends Page {
  override body() { return <main><h1>Packed next</h1><a href="/">Home route</a></main>; }
}
const app = new BrowserYvee({ id: "packed-browser", history: true });
app.register(Home, Next);
await app.mount();
`;
  await writeFile(join(consumer, "app.tsx"), appSource);
  await writeFile(join(consumer, "tsconfig.json"), JSON.stringify({ compilerOptions: { jsx: "react-jsx", jsxImportSource: "yvee" } }, null, 2));
  await writeFile(join(consumer, "index.html"), '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/packed-app.js"></script></body></html>\n');
  const outputDir = join(consumer, "public");
  const bundle = await Bun.build({ entrypoints: [join(consumer, "app.tsx")], target: "browser", format: "esm", outdir: outputDir, naming: "packed-app.js" });
  if (!bundle.success) throw new AggregateError(bundle.logs, "Bundling the installed-package TSX consumer failed.");
  const resolvedBrowser = await realpath(join(consumer, "node_modules", "yvee", browserTarget.slice(2)));
  const resolvedJsx = await realpath(join(consumer, "node_modules", "yvee", jsxTarget.slice(2)));
  assert.ok(resolvedBrowser.includes(`${join(consumer, "node_modules", "yvee", "dist")}/`), resolvedBrowser);
  assert.ok(resolvedJsx.includes(`${join(consumer, "node_modules", "yvee", "dist")}/`), resolvedJsx);

  const serve = (port: number) => Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
      const pathname = new URL(request.url).pathname;
      const file = pathname === "/packed-app.js" ? join(outputDir, "packed-app.js") : join(consumer, "index.html");
      try {
        return new Response(await readFile(file), { headers: { "content-type": pathname.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8" } });
      } catch {
        return new Response("Not found", { status: 404 });
      }
    },
  });
  try {
    server = serve(requestedPort);
  } catch (error) {
    const detail = error as { code?: string; message?: string };
    if (requestedPort === 0 || (detail.code !== "EADDRINUSE" && !detail.message?.includes("in use"))) throw error;
    console.warn(`Requested port ${requestedPort} is occupied; using an OS-assigned local port.`);
    const port = await new Promise<number>((resolvePort, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(0, "127.0.0.1", () => {
        const address = probe.address();
        if (!address || typeof address === "string") return reject(new Error("Could not allocate a local fixture port."));
        const selected = address.port;
        probe.close(error => error ? reject(error) : resolvePort(selected));
      });
    });
    server = serve(port);
  }
  const baseURL = `http://127.0.0.1:${server.port}`;
  console.log(`Packed consumer package: ${await realpath(join(consumer, "node_modules", "yvee"))}`);
  console.log(`Resolved browser export: ${resolvedBrowser}`);
  console.log(`Resolved JSX runtime export: ${resolvedJsx}`);
  console.log(`Packed file list: ${packed[0]!.files.map(file => file.path).sort().join(", ")}`);

  for (const [name, engine] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]] as const) {
    const browser = await engine.launch({ headless: true });
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(baseURL);
      await page.getByRole("heading", { name: "Packed home" }).waitFor();
      await page.getByRole("button", { name: "Count: 0" }).click();
      await page.getByRole("button", { name: "Count: 1" }).waitFor();
      await page.getByRole("link", { name: "Next route" }).click();
      await page.getByRole("heading", { name: "Packed next" }).waitFor();
      assert.deepEqual(errors, [], `${name} page errors`);
      console.log(`${name}: initial route, state interaction, and client route navigation passed (${browser.version()}).`);
    } finally {
      await browser.close();
    }
  }
} finally {
  server?.stop(true);
  await rm(scratch, { recursive: true, force: true });
}
