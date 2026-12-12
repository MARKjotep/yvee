import { buildBrowserGraph } from "./browser-build";
import type { PrerenderJob, StaticRoute } from "./prerender";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export type PublicFile = { file: string; sha256: string; immutable: boolean };
export type CssMode = "file" | "bundle";
export type Manifest = { version: 1; cssMode?: CssMode; base: string; serverEntry: string; browserEntry: string; stylesheets: string[]; assets: Record<string, PublicFile>; prerender?: { directory: "static"; routes: StaticRoute[] } };

export function normalizedBase(value: unknown): string {
  if (value === "/") return "/";
  if (typeof value !== "string" || !/^\/(?:[A-Za-z0-9_~-][A-Za-z0-9._~-]*)(?:\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*\/?$/.test(value)) throw new Error("Invalid base path: use an absolute mount path with ordinary URL segments");
  return value.replace(/\/$/, "");
}
export function canonicalPublicUrl(key:string,base:string):boolean {
  const prefix=base==="/"?"/":base+"/";
  if(!key.startsWith(prefix)||key.includes("?")||key.includes("#"))return false;
  try{
    return key.slice(1).split("/").every(segment=>{
      if(!segment)return false;
      const value=decodeURIComponent(segment);
      return value!=="."&&value!==".."&&!/[\\/?#\u0000-\u001f\u007f]/.test(value)&&encodeURIComponent(value)===segment;
    });
  }catch{return false;}
}
const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
function cssMode(value: unknown): CssMode {
  if (value === "file" || value === "bundle") return value;
  throw new Error('Invalid CSS mode: expected "file" or "bundle"');
}

/** Keep app-configured externals local to their browser or server graph. */
function externalPackages(value: unknown): { browser: string[]; server: string[] } {
  if (value === undefined) return { browser: [], server: [] };
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => key !== "browser" && key !== "server")) {
    throw new Error("Invalid external config: expected an object with browser and/or server arrays");
  }
  const external = value as Record<string, unknown>;
  function list(target: "browser" | "server"): string[] {
    const entries = external[target];
    if (entries === undefined) return [];
    if (!Array.isArray(entries) || entries.some(item =>
      typeof item !== "string" || !item || item.trim() !== item || /[\u0000-\u001f\u007f]/.test(item),
    )) throw new Error("Invalid external." + target + ": expected an array of nonempty specifiers");
    return [...new Set<string>(entries)];
  }
  return { browser: list("browser"), server: list("server") };
}

/** Copy raw CSS bytes and export the same immutable URL to both build graphs. */
function standaloneStylesheets(publicRoot: string, base: string) {
  const styles = new Map<string, { file: string; bytes: Uint8Array; digest: string }>();
  const snapshots = new Map<string, Promise<string>>();
  const prefix = (base === "/" ? "" : base) + "/assets/css/";
  const plugin: Bun.BunPlugin = {
    name: "yvee-css-file",
    setup(builder) {
      builder.onLoad({ filter: /\.css$/i, namespace: "file" }, async ({ path }) => {
        let url = snapshots.get(path);
        if (!url) {
          url = (async () => {
            const bytes = await readFile(path);
            const digest = sha(bytes), name = basename(path);
            const href = prefix + digest + "/" + encodeURIComponent(name);
            if (!canonicalPublicUrl(href, base)) throw new Error("Unsupported stylesheet URL: " + href);
            styles.set(href, { file: "styles/" + digest + ".css", bytes, digest });
            return href;
          })();
          snapshots.set(path, url);
        }
        return { loader: "js", contents: "export default " + JSON.stringify(await url) + ";" };
      });
    },
  };
  return {
    plugin,
    async emit() {
      const assets: Array<[string, PublicFile]> = [];
      for (const [href, { file, bytes, digest }] of [...styles].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
        await mkdir(dirname(join(publicRoot, file)), { recursive: true });
        await writeFile(join(publicRoot, file), bytes);
        assets.push([href, { file: "public/" + file, sha256: digest, immutable: true }]);
      }
      return assets;
    },
  };
}

function inside(root: string, target: string): string {
  const rel = relative(root, target);
  if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) throw new Error("Path outside expected root: " + target);
  return rel.split(sep).join("/");
}
async function input(root: string, path: unknown): Promise<string> {
  if (typeof path !== "string" || !path || isAbsolute(path)) throw new Error("Expected a project-relative file path");
  const pathOnDisk = await realpath(resolve(root, path));
  inside(root, pathOnDisk);
  if (!(await stat(pathOnDisk)).isFile()) throw new Error("Not a file: " + path);
  return pathOnDisk;
}
async function directory(path: string) {
  try { await mkdir(path); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  if (!(await lstat(path)).isDirectory()) throw new Error("Not a real directory: " + path);
}
async function target(options: Bun.BuildConfig) {
  const result = options.target === "browser" ? await buildBrowserGraph(options) : await Bun.build({ ...options, throw: false });
  if (!result.success || !result.outputs.length) throw new Error(options.target + " build failed:\n" + result.logs.map(String).join("\n"));
  return result.outputs;
}
async function prerenderConfig(root: string, base: string, value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("--prerender requires prerender.renderer, prerender.origin and prerender.routes in yvee.config.json");
  }
  const config = value as Record<string, unknown>;
  let origin: URL;
  try {
    if (typeof config.origin !== "string") throw new Error("missing origin");
    origin = new URL(config.origin);
    if (!/^https?:$/.test(origin.protocol) || origin.username || origin.password ||
        origin.pathname !== "/" || origin.search || origin.hash) throw new Error("not an origin");
  } catch { throw new Error("prerender.origin must be an HTTP(S) origin with no credentials, path, query or fragment"); }
  if (!Array.isArray(config.routes) || !config.routes.length) throw new Error("prerender.routes must list concrete public paths");
  const prefix = base === "/" ? "" : base;
  const seen = new Set<string>();
  const routes: StaticRoute[] = config.routes.map((route: unknown) => {
    if (typeof route !== "string" || !(route === "/" || /^(?:\/[A-Za-z0-9_-][A-Za-z0-9._~-]*)+$/.test(route)) ||
        route === "/assets" || route.startsWith("/assets/") || seen.has(route) ||
        route.split("/").some(segment => segment.toLowerCase() === "index.html")) {
      throw new Error("Invalid, reserved or duplicate public prerender route: " + String(route));
    }
    seen.add(route);
    const pathname = prefix + route;
    const directory = pathname.replace(/^\/|\/$/g, "");
    return { pathname, file: directory ? directory + "/index.html" : "index.html" };
  });
  return { renderer: await input(root, config.renderer), origin: origin.origin, routes };
}

async function runPrerender(root: string, runtime: string, job: PrerenderJob): Promise<void> {
  const data = join(runtime, "job.json");
  await writeFile(data, JSON.stringify(job));
  const runner = fileURLToPath(new URL("./prerender.ts", import.meta.url));
  const child = Bun.spawn([process.execPath, runner, data], { cwd: root, stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  let expired = false;
  const timer = setTimeout(() => { expired = true; child.kill("SIGKILL"); }, 120_000);
  try {
    const [code, output] = await Promise.all([child.exited, new Response(child.stderr).text()]);
    if (expired) throw new Error("Prerender renderer timed out");
    if (code) throw new Error("Prerender failed: " + (output.trim() || "renderer exited with status " + code));
  } finally { clearTimeout(timer); }
}

export async function assertSplitHost(root:string) {
  const path=resolve(root,"yvee.config.json");
  if(await Bun.file(path).exists() && (await Bun.file(path).json()).outputMode==="mirrored-universal") throw Error("Mirrored output uses your HTTP host, not yvee dev/start");
}
export async function build(rootPath: string, override?: string, cssOverride?: string, prerender = false): Promise<string> {
  const root = await realpath(rootPath);
  const config = JSON.parse(await readFile(await input(root, "yvee.config.json"), "utf8"));
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("Expected an object in yvee.config.json");
  const configuredBase = normalizedBase(config.basePath === undefined ? "/" : config.basePath);
  const base = override === undefined ? configuredBase : normalizedBase(override);
  const configuredCss = config.css === undefined ? "file" : cssMode(config.css);
  const css = cssOverride === undefined ? configuredCss : cssMode(cssOverride);
  const external = externalPackages(config.external);
  if(config.outputMode==="mirrored-universal"){
    if(prerender || config.prerender!==undefined || config.serverEntry!==undefined || external.server.length || css!=="file")throw Error("Mirrored output requires file CSS and does not support serverEntry, server externals, or prerender");
    const {mirrored}=await import("./mirrored");
    return mirrored(root,config,await input(root,config.browserEntry),await input(root,"tsconfig.json"),base,external.browser);
  }
  if(config.outputMode!==undefined && config.outputMode!=="split")throw Error("Unknown outputMode: "+config.outputMode);
  if(config.clientCleanup!==undefined)throw Error("clientCleanup is only supported in mirrored-universal output");
  const staticPlan = prerender ? await prerenderConfig(root, base, config.prerender) : undefined;
  const [browser, server, tsconfig] = await Promise.all([input(root, config.browserEntry), input(root, config.serverEntry), input(root, "tsconfig.json")]);
  const common = { tsconfig, format: "esm", minify: true, sourcemap: "none", define: { __YVEE_BASE__: JSON.stringify(base) } } as const;
  const builds = join(root, ".yvee", "builds");
  await directory(join(root, ".yvee")); await directory(builds);
  const stage = await mkdtemp(join(builds, ".staging-"));
  try {
    const pub = join(stage, "public"), priv = join(stage, "server");
    const standalone = css === "file" ? standaloneStylesheets(pub, base) : undefined;
    const stylesPlugin = standalone ? { plugins: [standalone.plugin] } : {};
    const outputs = await target({ ...common, ...stylesPlugin, target: "browser", external: external.browser, splitting: true, entrypoints: [browser], outdir: pub,
      naming: { entry: "entry/[name].[ext]", chunk: "chunks/[name]-[hash].[ext]", asset: "assets/[name]-[hash].[ext]" } });
    const files = await Promise.all(outputs.map(async o => {
      const file = inside(pub, o.path);
      if (o.kind === "sourcemap" || file.endsWith(".map")) throw new Error("Unexpected public source map");
      const bytes = await readFile(o.path);
      if (!bytes.length && o.kind === "entry-point") throw new Error("Empty public entry: " + file);
      return { file, kind: o.kind, digest: sha(bytes) };
    }));
    files.sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
    // The whole URL namespace changes if any public bytes or relative filenames change.
    const graph = sha(JSON.stringify(files.map(f => [f.file, f.digest])));
    const prefix = (base === "/" ? "" : base) + "/assets/" + graph + "/";
    const url = (file: string) => {
      const key = prefix + file.split("/").map(encodeURIComponent).join("/");
      if (!canonicalPublicUrl(key,base)) throw Error("Unsupported public artifact URL: "+key);
      return key;
    };
    const entries = files.filter(f => f.kind === "entry-point" && f.file.endsWith(".js"));
    if (entries.length !== 1) throw new Error("Expected exactly one browser JavaScript entry");
    const serverOutputs = await target({ ...common, ...stylesPlugin, target: "bun", external: external.server, splitting: false, entrypoints: [server], outdir: priv, naming: "entry.js" });
    const serverEntry = serverOutputs.find(o => o.kind === "entry-point");
    if (!serverEntry || !(await stat(serverEntry.path)).size) throw new Error("Missing server entry");
    const runtime = join(stage, ".prerender-runtime");
    let renderer: string | undefined;
    if (staticPlan) {
      const rendererOutputs = await target({ ...common, ...stylesPlugin, target: "bun", external: external.server,
        splitting: false, entrypoints: [staticPlan.renderer], outdir: runtime, naming: "renderer.js" });
      renderer = rendererOutputs.find(output => output.kind === "entry-point")?.path;
      if (!renderer) throw new Error("Missing prerender entry");
    }
    const stylesheetFiles = await standalone?.emit() ?? [];
    const manifest: Manifest = { version: 1, cssMode: css, base, serverEntry: "server/" + inside(priv, serverEntry.path),
      browserEntry: url(entries[0]!.file),
      stylesheets: [...files.filter(f => f.file.endsWith(".css")).map(f => url(f.file)), ...stylesheetFiles.map(([href]) => href)],
      assets: Object.fromEntries([
        ...files.map(f => [url(f.file), { file: "public/" + f.file, sha256: f.digest, immutable: true }]),
        ...stylesheetFiles,
      ]) };
    if (staticPlan) manifest.prerender = { directory: "static", routes: staticPlan.routes };
    await writeFile(join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    if (staticPlan && renderer) {
      await runPrerender(root, runtime, { generation: stage, renderer, origin: staticPlan.origin, routes: staticPlan.routes });
      await rm(runtime, { recursive: true, force: true });
    }
    const completed = join(builds, "generation-" + randomUUID());
    await rename(stage, completed);
    return completed;
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}
