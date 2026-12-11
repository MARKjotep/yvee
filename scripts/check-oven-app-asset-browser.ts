import { copyFile, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve, sep } from "node:path";
import { chromium, firefox, webkit } from "@playwright/test";
import { Oven } from "../test/compat/oven/index";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-oven-assets-browser-"));
const source = join(scratch, "app");
const output = join(scratch, "out");
const pngBytes = await readFile(join(root, "examples/yvee-bun/public/assets/greenhouse-hero.png"));
const fontBytes = await readFile(join(root, "node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff2"));
const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8"><rect width="8" height="8" fill="#246"/></svg>');
const css = '.hero { background-image: url("./greenhouse.svg"); }';

type OutputFile = { name: string; bytes: Buffer };

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(async entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  }))).flat();
}

function contentType(path: string): string {
  switch (extname(path)) {
    case ".css": return "text/css; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    case ".png": return "image/png";
    case ".svg": return "image/svg+xml";
    case ".woff2": return "font/woff2";
    default: return "application/octet-stream";
  }
}

try {
  await mkdir(source);
  await mkdir(output);
  await writeFile(join(source, "greenhouse.png"), pngBytes);
  await writeFile(join(source, "roboto-latin-400-normal.woff2"), fontBytes);
  await writeFile(join(source, "greenhouse.svg"), svgBytes);
  await writeFile(join(source, "app.css"), css);
  await writeFile(join(source, "entry.ts"), [
    'import pngUrl from "./greenhouse.png";',
    'import svgUrl from "./greenhouse.svg";',
    'import fontUrl from "./roboto-latin-400-normal.woff2";',
    'import "./app.css";',
    "export const assets = { pngUrl, svgUrl, fontUrl };",
  ].join("\n") + "\n");

  await new Oven({
    files: ["entry.ts"],
    dir: source,
    out: output,
    target: "browser",
    hashAsset: true,
    build: { publicPath: "/app/", format: "esm" },
  }).build();

  // Oven leaves the CSS url() intact; the app preserves this fixture URL by
  // copying the source asset beside the emitted root stylesheet.
  await copyFile(join(source, "greenhouse.svg"), join(output, "greenhouse.svg"));

  const files: OutputFile[] = await Promise.all((await listFiles(output)).map(async path => ({
    name: relative(output, path).split(sep).join("/"),
    bytes: await readFile(path),
  })));
  const byUrl = new Map(files.map(file => [`/app/${file.name}`, file]));
  const entry = files.find(file => file.name.endsWith(".js"));
  const stylesheet = files.find(file => file.name.endsWith(".css"));
  if (!entry) throw new Error("Oven emitted no JavaScript entry");
  if (!stylesheet) throw new Error("Oven emitted no CSS asset");

  const immutableAssetUrls = new Set(files
    .filter(file => file.name !== "greenhouse.svg" && (file.name.endsWith(".png") || file.name.endsWith(".svg") || file.name.endsWith(".woff2")))
    .map(file => `/app/${file.name}`));
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const pathname = new URL(request.url).pathname;
      if (pathname === "/app/" || pathname === "/app/index.html") {
        return new Response(`<!doctype html><html><head><link rel="stylesheet" href="/app/${stylesheet.name}"></head><body><main class="hero"></main></body></html>`, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
        });
      }
      const file = byUrl.get(pathname);
      if (!file) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" } });
      return new Response(file.bytes, {
        headers: {
          "content-type": contentType(file.name),
          "cache-control": immutableAssetUrls.has(pathname) ? "public, max-age=31536000, immutable" : "no-cache",
        },
      });
    },
  });

  try {
    const browsers = [
      ["Chromium", chromium],
      ["Firefox", firefox],
      ["WebKit", webkit],
    ] as const;
    for (const [name, browserType] of browsers) {
      const browser = await browserType.launch();
      try {
        const page = await browser.newPage();
        const htmlResponse = await page.goto(`http://127.0.0.1:${server.port}/app/`, { waitUntil: "networkidle" });
        if (!htmlResponse || htmlResponse.status() !== 200) throw new Error(`${name}: app HTML did not return 200`);
        if (htmlResponse.headers()["cache-control"] !== "no-cache") throw new Error(`${name}: mutable HTML is not revalidated`);

        const observed = await page.evaluate(async () => {
          const entryUrl = new URL("entry.js", location.href).href;
          const module = await import(entryUrl) as { assets: { pngUrl: string; svgUrl: string; fontUrl: string } };
          const images = await Promise.all([module.assets.pngUrl, module.assets.svgUrl].map(async src => {
            const image = new Image();
            image.src = src;
            await image.decode();
            const response = await fetch(src);
            return {
              src,
              width: image.naturalWidth,
              height: image.naturalHeight,
              status: response.status,
              contentType: response.headers.get("content-type"),
              cacheControl: response.headers.get("cache-control"),
            };
          }));
          const cssResponse = await fetch(document.querySelector("link[rel=stylesheet]")!.href);
          const font = new FontFace("RobotoFixture", `url("${module.assets.fontUrl}")`, { weight: "400", style: "normal" });
          await font.load();
          document.fonts.add(font);
          const fontResponse = await fetch(module.assets.fontUrl);
          const background = getComputedStyle(document.querySelector(".hero")!).backgroundImage;
          const cssAssetReference = background.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
          if (!cssAssetReference || cssAssetReference.startsWith("data:")) throw new Error(`file-backed CSS reference was not applied: ${background}`);
          const cssImage = new Image();
          cssImage.src = new URL(cssAssetReference, cssResponse.url).href;
          const cssAssetResponse = await fetch(cssImage.src);
          if (cssAssetResponse.ok) await cssImage.decode();
          const mutableHtml = await fetch("/app/user-profile.html");
          const mutableImage = await fetch("/app/site-logo.png");
          return {
            images,
            font: {
              src: module.assets.fontUrl,
              status: font.status,
              contentType: fontResponse.headers.get("content-type"),
              cacheControl: fontResponse.headers.get("cache-control"),
            },
            cssStatus: cssResponse.status,
            cssType: cssResponse.headers.get("content-type"),
            cssAsset: {
              src: cssImage.src,
              width: cssImage.naturalWidth,
              height: cssImage.naturalHeight,
              status: cssAssetResponse.status,
              contentType: cssAssetResponse.headers.get("content-type"),
              cacheControl: cssAssetResponse.headers.get("cache-control"),
              decoded: cssAssetResponse.ok && cssImage.naturalWidth > 0 && cssImage.naturalHeight > 0,
            },
            mutableHtml: { status: mutableHtml.status, cacheControl: mutableHtml.headers.get("cache-control") },
            mutableImage: { status: mutableImage.status, cacheControl: mutableImage.headers.get("cache-control") },
          };
        });

        if (observed.cssStatus !== 200 || !observed.cssType?.startsWith("text/css")) throw new Error(`${name}: CSS response/MIME failed: ${JSON.stringify(observed)}`);
        if (observed.cssAsset.status === 200) {
          if (!observed.cssAsset.decoded || observed.cssAsset.contentType !== "image/svg+xml") throw new Error(`${name}: CSS file asset response did not decode as SVG: ${JSON.stringify(observed.cssAsset)}`);
          if (observed.cssAsset.cacheControl !== "no-cache") throw new Error(`${name}: copied unhashed CSS asset must be revalidated: ${JSON.stringify(observed.cssAsset)}`);
        } else {
          throw new Error(`${name}: app-owned copy did not preserve CSS URL ${observed.cssAsset.src}: ${observed.cssAsset.status}`);
        }
        if (observed.mutableHtml.cacheControl !== "no-cache" || observed.mutableImage.cacheControl !== "no-cache") throw new Error(`${name}: unknown mutable paths were not revalidated: ${JSON.stringify(observed)}`);
        for (const image of observed.images) {
          const expectedType = image.src.endsWith(".png") ? "image/png" : "image/svg+xml";
          if (image.status !== 200 || image.width < 1 || image.height < 1) throw new Error(`${name}: browser did not decode ${image.src}: ${JSON.stringify(image)}`);
          if (image.contentType !== expectedType) throw new Error(`${name}: wrong MIME for ${image.src}: ${image.contentType}`);
          if (image.cacheControl !== "public, max-age=31536000, immutable") throw new Error(`${name}: hashed asset cache policy mismatch: ${image.cacheControl}`);
        }
        if (observed.font.status !== "loaded" || observed.font.contentType !== "font/woff2" || observed.font.cacheControl !== "public, max-age=31536000, immutable") throw new Error(`${name}: WOFF2 did not load with expected MIME/cache headers: ${JSON.stringify(observed.font)}`);
        console.log(`${name} ${browser.version()}: imported PNG/SVG decoded, copied CSS SVG decoded with revalidation, Roboto WOFF2 loaded, hashed asset cache headers and HTML revalidation passed.`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.stop(true);
  }
} finally {
  await rm(scratch, { recursive: true, force: true });
}
