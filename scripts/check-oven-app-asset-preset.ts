import { copyFile, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve, sep } from "node:path";
import { Oven } from "../test/compat/oven/index";

const root = resolve(import.meta.dir, "..");
const pngPath = join(root, "examples/yvee-bun/public/assets/greenhouse-hero.png");
const pngBytes = await readFile(pngPath);
const fontBytes = await readFile(join(root, "node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff2"));
const scratch = await mkdtemp(join(tmpdir(), "yvee-oven-app-assets-"));
const fixtureSource = join(scratch, "app");
const svgSource = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#246"/></svg>\n';
const svgBytes = Buffer.from(svgSource);
const cssSource = '.hero { background-image: url("./greenhouse.svg"); }\n';

type OutputFile = { name: string; bytes: Buffer };
type Build = { outputDir: string; files: OutputFile[]; js: string; css: string };

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(async entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  }))).flat();
}

async function build(
  label: string,
  publicPath: string,
  imageBytes = pngBytes,
  svgInput = svgBytes,
  fontInput = fontBytes,
): Promise<Build> {
  const outputDir = join(scratch, `${label}-output`);
  await mkdir(outputDir);
  await writeFile(join(fixtureSource, "greenhouse-hero.png"), imageBytes);
  await writeFile(join(fixtureSource, "greenhouse.svg"), svgInput);
  await writeFile(join(fixtureSource, "roboto-latin-400-normal.woff2"), fontInput);
  await new Oven({
    files: ["entry.ts"],
    dir: fixtureSource,
    out: outputDir,
    target: "browser",
    hashAsset: true,
    build: { publicPath, format: "esm" },
  }).build();

  // Oven 0.0.5 does not rewrite file-backed CSS URLs. This app-owned copy
  // preserves the fixture's unchanged URL beside the emitted root stylesheet.
  await copyFile(join(fixtureSource, "greenhouse.svg"), join(outputDir, "greenhouse.svg"));

  const paths = await listFiles(outputDir);
  const files = await Promise.all(paths.map(async path => ({
    name: relative(outputDir, path).split(sep).join("/"),
    bytes: await readFile(path),
  })));
  const js = files.filter(file => file.name.endsWith(".js")).map(file => file.bytes.toString("utf8")).join("\n");
  const css = files.filter(file => file.name.endsWith(".css")).map(file => file.bytes.toString("utf8")).join("\n");
  for (const [label, extension] of [["PNG", ".png"], ["SVG", ".svg"], ["WOFF2", ".woff2"]] as const) {
    const match = files.find(file => file.name.endsWith(extension) && file.name !== "greenhouse.svg");
    if (!match) throw new Error(`${label} asset was not emitted`);
    if (!/-[^/]+\.(?:png|svg|woff2)$/.test(match.name)) throw new Error(`${label} filename has no content hash: ${match.name}`);
  }
  if (!js.includes(`${publicPath}./`)) throw new Error(`JS output does not use publicPath ${publicPath}`);
  if (!css) throw new Error("CSS import did not produce an emitted stylesheet");
  if (!css.includes(".hero")) throw new Error("emitted stylesheet lost its CSS rule");
  if (!css.includes("greenhouse.svg")) throw new Error("emitted CSS lost the file-backed greenhouse.svg reference");
  if (!files.some(file => file.name.endsWith(".png") && file.bytes.equals(imageBytes))) throw new Error("emitted PNG bytes differ from input");
  if (!files.some(file => file.name.endsWith(".svg") && file.bytes.equals(svgInput))) throw new Error("emitted SVG bytes differ from input");
  if (!files.some(file => file.name.endsWith(".woff2") && file.bytes.equals(fontInput))) throw new Error("emitted WOFF2 bytes differ from input");
  return { outputDir, files, js, css };
}

function hostHeaders(path: string, contentType: string, immutableAssetUrls: ReadonlySet<string>): Record<string, string> {
  return {
    "content-type": contentType,
    "cache-control": immutableAssetUrls.has(path) ? "public, max-age=31536000, immutable" : "no-cache",
  };
}

try {
  await mkdir(fixtureSource);
  await writeFile(join(fixtureSource, "greenhouse.svg"), svgBytes);
  await writeFile(join(fixtureSource, "app.css"), cssSource);
  await writeFile(join(fixtureSource, "entry.ts"), [
    'import pngUrl from "./greenhouse-hero.png";',
    'import svgUrl from "./greenhouse.svg";',
    'import fontUrl from "./roboto-latin-400-normal.woff2";',
    'import "./app.css";',
    'export const assets = { pngUrl, svgUrl, fontUrl };',
  ].join("\n") + "\n");

  const rootBuild = await build("root", "/", pngBytes);
  const nestedBuild = await build("nested", "/app/", pngBytes);
  const repeatedBuild = await build("repeat", "/app/", pngBytes);
  const repeatedName = (result: Build, extension: string) => result.files.find(file => file.name.endsWith(extension) && file.name !== "greenhouse.svg")!.name;
  for (const extension of [".png", ".svg", ".woff2"]) {
    if (repeatedName(nestedBuild, extension) !== repeatedName(repeatedBuild, extension)) {
      throw new Error(`identical inputs produced different ${extension} hashes`);
    }
  }
  const changedBytes = Buffer.from(pngBytes);
  changedBytes[changedBytes.length - 1] = changedBytes[changedBytes.length - 1]! ^ 1;
  const changedBuild = await build("changed", "/app/", changedBytes);
  const changedSvg = Buffer.from(svgBytes.toString("utf8").replace("#246", "#247"));
  const changedSvgBuild = await build("changed-svg", "/app/", pngBytes, changedSvg);
  const changedFont = Buffer.from(fontBytes);
  changedFont[changedFont.length - 1] = changedFont[changedFont.length - 1]! ^ 1;
  const changedFontBuild = await build("changed-font", "/app/", pngBytes, svgBytes, changedFont);

  const pngName = (result: Build) => repeatedName(result, ".png");
  if (pngName(nestedBuild) !== pngName(repeatedBuild)) throw new Error("identical app builds did not produce a stable PNG hash");
  if (pngName(nestedBuild) === pngName(changedBuild)) throw new Error("changing one PNG byte did not change its hashed name");
  if (repeatedName(nestedBuild, ".svg") === repeatedName(changedSvgBuild, ".svg")) throw new Error("changing one SVG byte did not change its hashed name");
  if (repeatedName(nestedBuild, ".woff2") === repeatedName(changedFontBuild, ".woff2")) throw new Error("changing one font byte did not change its hashed name");
  if (!rootBuild.js.includes("/./") || !nestedBuild.js.includes("/app/./")) throw new Error("root/nested publicPath URLs are not both represented");

  const filesByUrl = new Map<string, OutputFile>();
  for (const file of nestedBuild.files) filesByUrl.set(`/app/${file.name}`, file);
  const immutableAssetUrls = new Set(nestedBuild.files
    .filter(file => file.name !== "greenhouse.svg" && (file.name.endsWith(".png") || file.name.endsWith(".svg") || file.name.endsWith(".woff2")))
    .map(file => `/app/${file.name}`));
  function hostResponse(path: string): Response {
    if (path === "/app/" || path === "/app/index.html") {
      return new Response("<!doctype html><script type=module src=/app/entry.js></script>", {
        headers: hostHeaders(path, "text/html; charset=utf-8", immutableAssetUrls),
      });
    }
    const file = filesByUrl.get(path);
    if (!file) return new Response("Not found", { status: 404, headers: hostHeaders(path, "text/plain; charset=utf-8", immutableAssetUrls) });
    const extension = extname(file.name);
    const contentType = extension === ".png" ? "image/png"
      : extension === ".svg" ? "image/svg+xml"
        : extension === ".woff2" ? "font/woff2"
        : extension === ".css" ? "text/css; charset=utf-8"
          : "text/javascript; charset=utf-8";
    return new Response(file.bytes, { headers: hostHeaders(path, contentType, immutableAssetUrls) });
  }
  const html = hostResponse("/app/");
  if (html.headers.get("cache-control") !== "no-cache") throw new Error("mutable HTML was not configured for revalidation");
  for (const path of immutableAssetUrls) {
    const file = filesByUrl.get(path)!;
    const response = hostResponse(path);
    if (!response.ok) throw new Error(`host fixture failed to serve ${file.name}: ${response.status}`);
    if (response.headers.get("cache-control") !== "public, max-age=31536000, immutable") {
      throw new Error(`hashed asset did not receive immutable caching: ${file.name}`);
    }
    const expectedMime = file.name.endsWith(".png") ? "image/png" : file.name.endsWith(".svg") ? "image/svg+xml" : undefined;
    if (expectedMime && response.headers.get("content-type") !== expectedMime) throw new Error(`wrong MIME for ${file.name}`);
    if (expectedMime && !Buffer.from(await response.arrayBuffer()).equals(file.bytes)) throw new Error(`served bytes differ for ${file.name}`);
  }
  const fontFile = nestedBuild.files.find(file => file.name.endsWith(".woff2"));
  if (!fontFile || !fontFile.bytes.subarray(0, 4).equals(Buffer.from("wOF2"))) throw new Error("valid WOFF2 fixture was not emitted");
  const fontResponse = hostResponse(`/app/${fontFile.name}`);
  if (fontResponse.headers.get("content-type") !== "font/woff2" || fontResponse.headers.get("cache-control") !== "public, max-age=31536000, immutable") {
    throw new Error("hashed font response MIME/cache policy failed");
  }
  const cssFile = nestedBuild.files.find(file => file.name.endsWith(".css"));
  if (cssFile && hostResponse(`/app/${cssFile.name}`).headers.get("content-type") !== "text/css; charset=utf-8") {
    throw new Error("host fixture did not serve CSS as text/css");
  }
  if (!cssFile) throw new Error("nested build did not emit a stylesheet");
  const cssAssetReference = cssFile.bytes.toString("utf8").match(/url\(["']?(.*?)["']?\)/)?.[1];
  if (!cssAssetReference) throw new Error("emitted CSS did not retain the file-backed asset reference");
  const cssAssetPath = new URL(cssAssetReference, `https://fixture.invalid/app/${cssFile.name}`).pathname;
  const cssAssetResolves = filesByUrl.has(cssAssetPath);
  const mutable = hostResponse("/app/index.html");
  if (mutable.headers.get("cache-control") !== "no-cache") throw new Error("mutable HTML cache policy changed");
  for (const path of ["/app/user-profile.html", "/app/site-logo.png"]) {
    const response = hostResponse(path);
    if (response.status !== 404 || response.headers.get("cache-control") !== "no-cache") {
      throw new Error(`unknown mutable path was not revalidated: ${path}`);
    }
  }
  if (!cssAssetResolves) throw new Error(`app-owned copy did not preserve CSS URL ${cssAssetPath}`);
  if (immutableAssetUrls.has(cssAssetPath)) throw new Error("copied unhashed CSS asset must not receive immutable caching");
  console.log("Oven app asset preset fixture passed (PNG/SVG/WOFF2 imports; root/nested paths; repeat/change hashes; explicit cache allowlist; mutable path checks; app-owned CSS asset copy).");
  console.log(`Root JS: ${rootBuild.js.match(/[^"']+\.png/g)?.[0] ?? "emitted"}`);
  console.log(`Nested hashed PNG: ${pngName(nestedBuild)}`);
  console.log(`Changed-byte PNG: ${pngName(changedBuild)}`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
