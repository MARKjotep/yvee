import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-assets-"));

type Meta = {
  inputs: Record<string, { bytesInOutput?: number; imports: Array<{ path: string; kind: string }> }>;
  outputs: Record<string, {
    bytes: number;
    entryPoint?: string;
    inputs: Record<string, { bytesInOutput: number }>;
    imports: Array<{ path: string; kind: string }>;
  }>;
};

function run(name: string, entries: string[], flags: string[]) {
  const output = join(scratch, name);
  const metafile = join(scratch, `${name}.meta.json`);
  const args = ["build", ...flags, `--outdir=${output}`, `--metafile=${metafile}`, ...entries];
  console.log(`\n$ bun ${args.join(" ")}`);
  const result = spawnSync("bun", args, { cwd: root, encoding: "utf8" });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`Bun build ${name} failed with status ${result.status}`);
  return { output, metafile };
}

async function report(name: string, paths: { output: string; metafile: string }) {
  const meta = JSON.parse(await readFile(paths.metafile, "utf8")) as Meta;
  async function walk(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(entry => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    }));
    return nested.flat();
  }
  const files = await walk(paths.output);
  const rows = await Promise.all(files.map(async path => {
    const bytes = await readFile(path);
    const text = path.endsWith(".css") ? bytes.toString("utf8") : undefined;
    const urls = text ? [...text.matchAll(/url\(([^)]+)\)/g)].map(match => match[1]?.trim()) : [];
    const selectors = text ? [...text.matchAll(/(?:^|})([^{}]+)\{/g)].map(match => match[1]?.trim()) : [];
    return { file: relative(paths.output, path), bytes: bytes.byteLength, gzip: Bun.gzipSync(bytes).byteLength, urls, selectors };
  }));
  console.log(`\n[${name}] output sizes (bytes; gzip):`);
  for (const row of rows) console.log(`  ${row.file}: ${row.bytes}; ${row.gzip}${row.urls.length ? `; urls: ${row.urls.join(", ")}` : ""}${row.selectors.length ? `; rule order: ${row.selectors.join(" → ")}` : ""}`);
  console.log(`[${name}] metafile entry/chunk graph:`);
  for (const [path, output] of Object.entries(meta.outputs)) {
    const local = relative(paths.output, path);
    const kind = output.entryPoint ? `entry ${output.entryPoint}` : "chunk/asset";
    const imports = output.imports.map(item => `${item.kind}:${item.path}`).join(", ") || "—";
    const sources = Object.entries(output.inputs)
      .sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)
      .slice(0, 8)
      .map(([source, item]) => `${source}=${item.bytesInOutput}`)
      .join(", ");
    console.log(`  ${local} (${kind}; ${output.bytes} bytes) -> ${imports}; inputs: ${sources}`);
  }
  console.log(`[${name}] dependency edges:`);
  for (const [source, input] of Object.entries(meta.inputs)) {
    if (!input.imports.length) continue;
    console.log(`  ${source} -> ${input.imports.map(item => `${item.path} [${item.kind}]`).join(", ")}`);
  }
}

try {
  const fixture = "browser/fixture/assets";
  const minimal = run("minimal", [`${fixture}/minimal.ts`], [
    "--target=browser", "--format=esm", "--production", "--sourcemap=external",
  ]);
  const split = run("split", [`${fixture}/route-a.ts`, `${fixture}/route-b.ts`], [
    "--target=browser", "--format=esm", "--production", "--splitting", "--sourcemap=external",
  ]);
  const cssChunked = run("split-css-chunking", [`${fixture}/route-a.ts`, `${fixture}/route-b.ts`], [
    "--target=browser", "--format=esm", "--production", "--splitting", "--css-chunking", "--sourcemap=external",
  ]);
  const ssr = run("ssr", [`${fixture}/ssr.ts`], [
    "--target=bun", "--format=esm", "--production", "--sourcemap=external",
  ]);
  const optional = run("optional-subsystems", [
    "src/yvee/platform/request.ts", "src/yvee/platform/cookie.ts",
    "src/yvee/platform/websocket.ts", "src/yvee/platform/streams.ts",
    "src/yvee/platform/storage.ts", "src/core/storage/storage.core.ts",
    "src/core/indexeddb/index.ts",
  ], ["--target=browser", "--format=esm", "--production", "--splitting", "--sourcemap=external"]);
  await report("minimal", minimal);
  await report("split", split);
  await report("split-css-chunking", cssChunked);
  await report("ssr", ssr);
  await report("optional-subsystems", optional);
  console.log(`\nAll Bun outputs and metafiles were isolated under ${scratch} and will be removed.`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
