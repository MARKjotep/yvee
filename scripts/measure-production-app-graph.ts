import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(import.meta.dir, "..");
const appRoot = join(root, "test/yvee-bun");
const scratch = await mkdtemp(join(tmpdir(), "yvee-production-app-graph-"));

type Import = { path: string; kind: string; external?: boolean };
type Output = {
  bytes: number;
  entryPoint?: string;
  imports: Import[];
  inputs: Record<string, { bytesInOutput: number }>;
};
type Metafile = { outputs: Record<string, Output> };

const routes = [
  { path: "/", source: "routes/home.tsx", views: ["views/home.tsx"], css: ["home.css"] },
  { path: "/features", source: "routes/features.tsx", views: ["views/features.tsx"], css: [] },
  { path: "/studio", source: "routes/studio.tsx", views: ["views/studio.tsx"], css: ["studio.css"] },
  { path: "/metadata", source: "routes/metadata.tsx", views: ["views/metadata.tsx"], css: ["metadata.css"] },
  { path: "/async-dom", source: "routes/async-dom.tsx", views: ["views/async-dom.tsx"], css: [] },
  {
    path: "/dashboard",
    source: "routes/dashboard.tsx",
    views: [
      "views/dashboard/shell.tsx", "views/dashboard/overview.tsx",
      "views/dashboard/settings.tsx", "views/dashboard/analytics/chrome.tsx",
      "views/dashboard/analytics/overview.tsx", "views/dashboard/analytics/retention.tsx",
    ],
    css: ["dashboard.css"],
  },
  { path: "/tasks", source: "routes/tasks.tsx", views: ["views/tasks.tsx"], css: ["tasks.css"] },
] as const;

function normalized(path: string) {
  return path.replaceAll("\\", "/");
}

function bytes(data: Uint8Array) {
  return { raw: data.byteLength, gzip: gzipSync(data, { level: 9 }).byteLength };
}

function packageName(path: string) {
  const match = normalized(path).match(/(?:^|\/)node_modules\/(?:\.bun\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
  return match?.[1];
}

try {
  const outdir = join(scratch, "dist");
  const result = await Bun.build({
    entrypoints: [join(appRoot, "index.tsx")],
    outdir,
    naming: { entry: "entry.js", chunk: "[name]-[hash].js", asset: "[name]-[hash].[ext]" },
    target: "browser",
    format: "esm",
    splitting: true,
    minify: true,
    sourcemap: "none",
    metafile: true,
    packages: "bundle",
    external: [],
    loader: { ".css": "file" },
    jsx: { runtime: "automatic", importSource: "yvee", development: false },
  });
  if (!result.success || !result.metafile) {
    throw new Error(`Production app graph build failed: ${result.logs.map((log) => log.message).join("\n")}`);
  }

  const graph = result.metafile as Metafile;
  const outputEntries = Object.entries(graph.outputs).map(([path, meta]) => [resolve(outdir, path), meta] as const);
  const byPath = new Map(outputEntries);
  const entry = outputEntries.find(([, meta]) => meta.entryPoint && normalized(meta.entryPoint).endsWith("test/yvee-bun/index.tsx"));
  if (!entry) throw new Error("Production app graph did not emit an entry output for test/yvee-bun/index.tsx");

  const reachable = new Map<string, Set<string>>();
  const visit = (start: string, includeDynamicImports = false) => {
    const seen = new Set<string>();
    const walk = (path: string) => {
      if (seen.has(path)) return;
      seen.add(path);
      const output = byPath.get(path);
      if (!output) throw new Error(`Metafile references missing output ${path}`);
      for (const edge of output.imports) {
        if (!edge.external && (includeDynamicImports || edge.kind !== "dynamic-import")) walk(resolve(dirname(path), edge.path));
      }
    };
    walk(start);
    return seen;
  };
  const bootstrapOutputs = visit(entry[0]);

  const assetBytes = new Map<string, Uint8Array>();
  for (const [path] of outputEntries) assetBytes.set(path, await readFile(path));
  const sizeOf = (paths: Iterable<string>) => {
    const selected = [...new Set(paths)].map((path) => assetBytes.get(path)).filter((value): value is Uint8Array => value !== undefined);
    const combined = Buffer.concat(selected);
    return { raw: combined.byteLength, gzip: gzipSync(combined, { level: 9 }).byteLength };
  };
  const outputInfo = (path: string) => {
    const metadata = byPath.get(path)!;
    const file = assetBytes.get(path)!;
    const inputRows = Object.entries(metadata.inputs)
      .filter(([, item]) => item.bytesInOutput > 0)
      .sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)
      .map(([input, item]) => ({ path: normalized(input), bytesInOutput: item.bytesInOutput, dependency: packageName(input) ?? null }));
    const dependencies = [...new Set(inputRows.map((row) => row.dependency).filter((name): name is string => name !== null))].sort();
    return {
      path: normalized(relative(outdir, path)),
      kind: metadata.entryPoint ? "entry" : path.endsWith(".css") ? "css" : "chunk",
      size: bytes(file),
      imports: metadata.imports.map(({ path: imported, kind, external }) => ({ path: normalized(imported), kind, external: Boolean(external) })),
      dependencies,
      inputs: inputRows,
    };
  };

  const jsOutputs = [...bootstrapOutputs].filter((path) => path.endsWith(".js"));
  const entryPath = entry[0];
  const nonEntryBootstrap = jsOutputs.filter((path) => path !== entryPath && !path.endsWith(".css"));
  const dynamicPaths = new Map<string, Set<string>>();
  for (const [outputPath, metadata] of outputEntries) {
    if (!bootstrapOutputs.has(outputPath)) continue;
    for (const edge of metadata.imports) {
      if (edge.kind !== "dynamic-import" || edge.external) continue;
      const target = resolve(dirname(outputPath), edge.path);
      dynamicPaths.set(target, visit(target, true));
    }
  }

  const routeReports = [];
  for (const route of routes) {
    const sourcePath = normalized(route.source);
    const viewPaths = route.views.map(normalized);
    const relevant = new Set<string>();
    for (const path of dynamicPaths.keys()) {
      const meta = byPath.get(path)!;
      const inputs = Object.keys(meta.inputs).map(normalized);
      if (inputs.some((input) => input.endsWith(sourcePath)) || viewPaths.some((view) => inputs.some((input) => input.endsWith(view)))) relevant.add(path);
    }
    const styles = route.css.map((file) => ({
      path: `/styles/${file}`,
      source: normalized(relative(root, join(appRoot, "styles", file))),
    }));
    routeReports.push({
      route: route.path,
      chunks: [...relevant].sort().map(outputInfo),
      css: await Promise.all(styles.map(async (style) => ({ ...style, size: bytes(await readFile(join(appRoot, "styles", style.source.split("/").at(-1)!))) }))),
      size: sizeOf(relevant),
    });
  }

  const cssFiles = ["shared.css", ...new Set(routes.flatMap((route) => route.css))];
  const cssAssets = await Promise.all(cssFiles.map(async (file) => ({
    path: `/styles/${file}`,
    source: normalized(relative(root, join(appRoot, "styles", file))),
    size: bytes(await readFile(join(appRoot, "styles", file))),
    requiredAtBootstrap: file === "shared.css",
    dependencies: [],
  })));
  const dependencies = new Map<string, number>();
  for (const path of bootstrapOutputs) {
    for (const [input, contribution] of Object.entries(byPath.get(path)!.inputs)) {
      const dependency = packageName(input);
      if (dependency && contribution.bytesInOutput > 0) dependencies.set(dependency, (dependencies.get(dependency) ?? 0) + contribution.bytesInOutput);
    }
  }
  const bootstrapJs = [entryPath, ...nonEntryBootstrap];
  const report = {
    schemaVersion: 1,
    generatedBy: `Bun ${Bun.version}`,
    fixture: "test/yvee-bun/index.tsx (representative Yvee Bun demo; production minified browser split build)",
    methodology: {
      build: "Bun.build, browser ESM, splitting/minify enabled, metafile enabled, scratch output removed after report generation",
      bootstrap: "Entry plus statically reachable JS and any emitted assets; route JS is associated through dynamic-import output attribution to route/view source inputs.",
      css: "Demo stylesheets are explicitly linked from route head metadata and app-level app.head(); Bun does not see these URL references as CSS imports, so they are measured directly from their served source files.",
      gzip: "Level 9 gzip of concatenated files within each category; individual asset sizes also include per-file gzip.",
      limitations: ["Route CSS association follows explicit href declarations in this fixture; it does not render every route to discover runtime-conditional head output.", "No dependency is installed or bundled into this source fixture; dependency attribution comes from emitted metafile inputs."],
    },
    bootstrap: {
      requiredJs: bootstrapJs.map(outputInfo),
      requiredCss: cssAssets.filter((asset) => asset.requiredAtBootstrap),
      size: { js: sizeOf(bootstrapJs), css: bytes(await readFile(join(appRoot, "styles/shared.css"))) },
    },
    runtime: { outputs: bootstrapJs.map(outputInfo), size: sizeOf(bootstrapJs) },
    routes: routeReports,
    css: { assets: cssAssets, total: bytes(Buffer.concat(await Promise.all(cssFiles.map((file) => readFile(join(appRoot, "styles", file)))))) },
    dependencies: [...dependencies].sort(([a], [b]) => a.localeCompare(b)).map(([name, bytesInOutput]) => ({ name, bytesInOutput })),
    allOutputs: outputEntries.map(([path]) => outputInfo(path)),
  };

  console.log(JSON.stringify(report, null, 2));
} finally {
  await rm(scratch, { recursive: true, force: true });
}
