import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { accountNavigation, type Destination, type OutputNode } from "./production-route-cost";

const root = resolve(import.meta.dir, "..");
const requestedFixtureRoot = Bun.argv[2] ?? "examples/yvee-bun";
if (requestedFixtureRoot.startsWith("/") || requestedFixtureRoot.split(/[\\/]/).includes("..")) {
  throw new Error("Demo fixture root must be a repository-relative path without parent traversal");
}
const fixtureRoot = normalized(requestedFixtureRoot);
const appRoot = resolve(root, fixtureRoot);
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
  return {
    raw: data.byteLength,
    gzip: gzipSync(data, { level: 9 }).byteLength,
    brotli: brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).byteLength,
  };
}

function packageName(path: string) {
  const match = normalized(path).match(/(?:^|\/)node_modules\/(?:\.bun\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
  return match?.[1];
}

async function sourceFiles(directory: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(join(directory, prefix), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await sourceFiles(directory, path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

async function contentIdentity(directory: string, paths: string[]) {
  const hash = createHash("sha256");
  for (const path of [...paths].sort()) {
    hash.update(path.replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(await readFile(join(directory, path)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

try {
  const requiredFixtureFiles = [
    "index.tsx",
    ...routes.flatMap((route) => [route.source, ...route.views, ...route.css.map((file) => `styles/${file}`)]),
    "styles/shared.css",
  ];
  for (const file of requiredFixtureFiles) {
    try {
      await readFile(join(appRoot, file));
    } catch {
      throw new Error(`Demo fixture ${fixtureRoot} is missing required workload file ${file}`);
    }
  }
  // Hash the fixture's authored workload sources. Generated public assets, documentation,
  // and the server entry are outside this browser graph measurement.
  const workloadFiles = (await sourceFiles(appRoot)).filter((file) =>
    !file.startsWith("public/") && file !== "README.md" && file !== "server.ts" &&
    /\.(?:tsx?|mts|cts|css)$/.test(file),
  );
  const workloadHash = createHash("sha256");
  workloadHash.update(await contentIdentity(appRoot, workloadFiles));
  workloadHash.update(JSON.stringify(routes));
  const fixtureIdentity = `sha256:${workloadHash.digest("hex")}`;
  const frameworkFiles = (await sourceFiles(join(root, "src"))).map((file) => `src/${file}`);
  const frameworkSourceIdentity = `sha256:${await contentIdentity(root, frameworkFiles)}`;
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
  const expectedEntry = `${fixtureRoot}/index.tsx`;
  const entry = outputEntries.find(([, meta]) => meta.entryPoint && normalized(meta.entryPoint).endsWith(expectedEntry));
  if (!entry) throw new Error(`Production app graph did not emit an entry output for ${expectedEntry}`);

  const visit = (start: string) => {
    const seen = new Set<string>();
    const walk = (path: string) => {
      if (seen.has(path)) return;
      seen.add(path);
      const output = byPath.get(path);
      if (!output) throw new Error(`Metafile references missing output ${path}`);
      for (const edge of output.imports) {
        if (!edge.external && edge.kind !== "dynamic-import") walk(resolve(dirname(path), edge.path));
      }
    };
    walk(start);
    return seen;
  };
  const bootstrapOutputs = visit(entry[0]);

  const assetBytes = new Map<string, Uint8Array>();
  for (const [path] of outputEntries) assetBytes.set(path, await readFile(path));
  const fileSizes = new Map([...assetBytes].map(([path, data]) => [path, bytes(data)]));
  const sizeOf = (paths: Iterable<string>) => {
    const selected = [...new Set(paths)].map((path) => assetBytes.get(path)).filter((value): value is Uint8Array => value !== undefined);
    return bytes(Buffer.concat(selected));
  };
  const outputInfo = (path: string) => {
    const metadata = byPath.get(path)!;
    const inputRows = Object.entries(metadata.inputs)
      .filter(([, item]) => item.bytesInOutput > 0)
      .sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)
      .map(([input, item]) => ({ path: normalized(input), bytesInOutput: item.bytesInOutput, dependency: packageName(input) ?? null }));
    const dependencies = [...new Set(inputRows.map((row) => row.dependency).filter((name): name is string => name !== null))].sort();
    return {
      path: normalized(relative(outdir, path)),
      kind: metadata.entryPoint ? "entry" : path.endsWith(".css") ? "css" : "chunk",
      size: fileSizes.get(path)!,
      imports: metadata.imports.map(({ path: imported, kind, external }) => ({ path: normalized(imported), kind, external: Boolean(external) })),
      dependencies,
      inputs: inputRows,
    };
  };

  const jsOutputs = [...bootstrapOutputs].filter((path) => path.endsWith(".js"));
  const entryPath = entry[0];
  const nonEntryBootstrap = jsOutputs.filter((path) => path !== entryPath && !path.endsWith(".css"));
  const dynamicPaths = new Set<string>();
  for (const [outputPath, metadata] of outputEntries) {
    if (!bootstrapOutputs.has(outputPath)) continue;
    for (const edge of metadata.imports) {
      if (edge.kind !== "dynamic-import" || edge.external) continue;
      const target = resolve(dirname(outputPath), edge.path);
      dynamicPaths.add(target);
    }
  }

  const routeReports = [];
  for (const route of routes) {
    const sourcePath = normalized(route.source);
    const viewPaths = route.views.map(normalized);
    const relevant = new Set<string>();
    for (const path of dynamicPaths) {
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
  // Keep the v1 route inventory intact. Dashboard's views are alternatives,
  // not a single page load. Source order is the explicit lazy selection order.
  const dashboardTabs = [
    ["/dashboard", "overview"],
    ["/dashboard?tab=settings", "settings"],
    ["/dashboard?tab=analytics%2Foverview", "analytics/chrome", "analytics/overview"],
    ["/dashboard?tab=analytics%2Fretention", "analytics/chrome", "analytics/retention"],
  ] as const;
  const destinations: Destination[] = routes.flatMap((route): Destination[] => {
    const declaredCss = route.css.map(file => `/styles/${file}`);
    if (route.path !== "/dashboard") {
      return [{ route: route.path, selectedSources: [route.source, ...route.views], declaredCss }];
    }
    return dashboardTabs.map(([path, ...views]) => ({
      route: path, declaredCss,
      selectedSources: [route.source, "views/dashboard/shell.tsx", ...views.map(view => `views/dashboard/${view}.tsx`)],
    }));
  });
  const outputUrl = (path: string) => "/" + normalized(relative(outdir, path));
  const js = new Map<string, OutputNode>();
  for (const [path, meta] of outputEntries) {
    if (!path.endsWith(".js")) continue;
    const sources = [...new Set([...(meta.entryPoint ? [meta.entryPoint] : []), ...Object.keys(meta.inputs)])]
      .map(normalized).filter(input => input.startsWith(fixtureRoot + "/")).map(input => input.slice(fixtureRoot.length + 1));
    js.set(outputUrl(path), {
      sources, size: fileSizes.get(path)!,
      imports: meta.imports.filter(edge => !edge.external && edge.path.endsWith(".js")).map(edge => ({
        url: outputUrl(resolve(dirname(path), edge.path)), dynamic: edge.kind === "dynamic-import",
      })),
    });
  }
  const navigation = accountNavigation(
    js, outputUrl(entryPath), new Map(cssAssets.map(asset => [asset.path, asset])),
    cssAssets.filter(asset => asset.requiredAtBootstrap).map(asset => asset.path),
    destinations, ["/", ...dashboardTabs.map(([path]) => path), "/dashboard", "/"],
  );
  const report = {
    schemaVersion: 1,
    generatedBy: `Bun ${Bun.version}`,
    fixture: `${fixtureRoot}/index.tsx (production minified browser split build)`,
    fixtureIdentity,
    fixturePath: fixtureRoot,
    workloadFiles,
    frameworkSourceIdentity,
    methodology: {
      build: "Bun.build, browser ESM, splitting/minify enabled, metafile enabled, scratch output removed after report generation",
      bootstrap: "Entry plus statically reachable JS and any emitted assets; route JS is associated through dynamic-import output attribution to route/view source inputs.",
      css: "Demo stylesheets are explicitly linked from route head metadata and app-level app.head(); Bun does not see these URL references as CSS imports, so they are measured directly from their served source files.",
      gzip: "Legacy categories: level 9 gzip of concatenated files within each category; individual asset sizes also include per-file gzip.",
      brotli: "Quality 9 Brotli over the same per-file or concatenated bytes as gzip.",
      navigation: "Source model only, not observed GETs: entry static closure, then only selected dynamic edges and their static JS closures. Cold rows start fresh; journey rows reuse URLs. CSS is a separate declared-href inventory. Sum each unique file independently at gzip level 9 and Brotli quality 9.",
      compressionVersions: { zlib: process.versions.zlib ?? "not exposed", brotli: process.versions.brotli ?? "not exposed" },
      limitations: ["Route CSS association follows explicit href declarations in this fixture; it does not render every route to discover runtime-conditional head output.", "No dependency is installed or bundled into this source fixture; dependency attribution comes from emitted metafile inputs."],
    },
    bootstrap: {
      requiredJs: bootstrapJs.map(outputInfo),
      requiredCss: cssAssets.filter((asset) => asset.requiredAtBootstrap),
      size: { js: sizeOf(bootstrapJs), css: bytes(await readFile(join(appRoot, "styles/shared.css"))) },
    },
    runtime: { outputs: bootstrapJs.map(outputInfo), size: sizeOf(bootstrapJs) },
    routes: routeReports,
    navigation,
    css: { assets: cssAssets, total: bytes(Buffer.concat(await Promise.all(cssFiles.map((file) => readFile(join(appRoot, "styles", file)))))) },
    dependencies: [...dependencies].sort(([a], [b]) => a.localeCompare(b)).map(([name, bytesInOutput]) => ({ name, bytesInOutput })),
    allOutputs: outputEntries.map(([path]) => outputInfo(path)),
  };

  console.log(JSON.stringify(report, null, 2));
} finally {
  await rm(scratch, { recursive: true, force: true });
}
