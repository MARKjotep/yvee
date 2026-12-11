import { constants } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Manifest } from "./build";

export type StaticRoute = { pathname: string; file: string };
export type PrerenderJob = {
  generation: string;
  renderer: string;
  origin: string;
  routes: StaticRoute[];
};
type RenderContext = { url: string; manifest: Manifest };
type RenderResult = { html: string; status: number };
type Renderer = (context: RenderContext) => RenderResult | Promise<RenderResult>;

/** Run explicitly requested application rendering in a separate Bun process. */
async function generate(job: PrerenderJob): Promise<void> {
  const manifest: Manifest = await Bun.file(join(job.generation, "manifest.json")).json();
  const render: Renderer = (await import(pathToFileURL(job.renderer).href)).default;
  if (typeof render !== "function") throw new Error("Prerender entry must default-export a renderer function");
  const output = join(job.generation, "static");

  for (const [url, asset] of Object.entries(manifest.assets)) {
    // Public URL components were validated when creating the manifest.
    const file = join(output, ...url.slice(1).split("/").map(decodeURIComponent));
    await mkdir(dirname(file), { recursive: true });
    await copyFile(join(job.generation, asset.file), file, constants.COPYFILE_EXCL);
  }
  for (const route of job.routes) {
    const url = new URL(route.pathname, job.origin).href;
    const result = await render({ url, manifest });
    if (result?.status !== 200) throw new Error("Prerender " + route.pathname + " expected status 200, got " + String(result?.status));
    if (typeof result.html !== "string" || !result.html.trim()) {
      throw new Error("Prerender " + route.pathname + " did not return HTML");
    }
    const file = join(output, route.file);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, result.html, { flag: "wx" });
  }
}

if (import.meta.main) {
  try {
    const job: PrerenderJob = await Bun.file(Bun.argv[2]!).json();
    await generate(job);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
