import { rollup } from "rollup";
import { dts } from "rollup-plugin-dts";
import { mkdir, mkdtemp, open, readdir, readFile, rename, rm } from "node:fs/promises";
import ts from "typescript";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runBuilderPhases } from "./builder-phases";

const buildMode = process.env.YVEE_BUILD_MODE ?? "production";
if (buildMode !== "development" && buildMode !== "production") {
  throw new Error(`Invalid YVEE_BUILD_MODE "${buildMode}". Expected "development" or "production".`);
}

/**
 * Automatic JSX transform shared by the package entries: Bun resolves
 * `yvee/jsx-runtime` through the root tsconfig paths, so the emitted bundles
 * are self-contained and only consumers compiling their own `.tsx` resolve the
 * published subpath.
 */
const jsx = {
  runtime: "automatic",
  importSource: "yvee",
  development: buildMode === "development",
} as const;

/**
 * All public entries are built together with splitting on, so root, platform,
 * and JSX modules resolve to one shared copy of runtime classes.
 */
const sourceEntries = ["index", "browser", "server", "service-worker", "worker", "jsx-runtime"] as const;
const declarationEntries = ["index", "browser", "server", "service-worker", "worker"] as const;
const workspace = import.meta.dir;
const lockPath = join(workspace, ".yvee-library-build.lock");
const lock = await open(lockPath, "wx").catch(async (error: NodeJS.ErrnoException) => {
  if (error.code !== "EEXIST") throw error;
  const owner = (await readFile(lockPath, "utf8").catch(() => "")).trim();
  throw new Error(`A Yvee library build already holds ${lockPath}${owner ? ` (PID ${owner})` : ""}. If interrupted, verify that no build is running before removing the lock.`, { cause: error });
});
async function releaseLock(): Promise<void> {
  try { await lock.close(); }
  finally { await rm(lockPath, { force: true }); }
}
const stagingRoot = await (async () => {
  try {
    await lock.writeFile(String(process.pid) + "\n");
    return await mkdtemp(join(workspace, ".yvee-library-build-"));
  } catch (error) {
    await releaseLock();
    throw error;
  }
})();
const typeRoot = join(stagingRoot, "types");
const distRoot = join(stagingRoot, "dist");
const dist = join(workspace, "dist");
let preserveRecovery = false;

async function emitDeclarations(): Promise<void> {
  const tsc = fileURLToPath(import.meta.resolve("typescript/lib/tsc.js"));
  const result = Bun.spawnSync(
    [process.execPath, tsc, "-p", join(workspace, "tsconfig.build.json"), "--declarationDir", typeRoot],
    { cwd: workspace, stdout: "pipe", stderr: "pipe" },
  );
  if (result.exitCode !== 0) {
    throw new Error([result.stdout.toString(), result.stderr.toString()].filter(Boolean).join("\n"));
  }
}

async function bundleDeclarations(): Promise<void> {
  const declarations = await rollup({
    input: Object.fromEntries(declarationEntries.map(name => [name, join(typeRoot, name + ".d.ts")])),
    plugins: [{
      name: "yvee-declaration-alias",
      resolveId(source, importer) {
        if (!source.startsWith("@/")) return null;
        return this.resolve(join(typeRoot, source.slice(2)), importer, { skipSelf: true });
      },
    }, dts()],
  });
  try {
    await declarations.write({
      dir: distRoot,
      format: "esm",
      entryFileNames: "[name].d.ts",
      chunkFileNames: "chunks/[name]-[hash].d.ts",
      banner: chunk => `/// <reference path="${chunk.fileName.includes("/") ? "../" : "./"}assets.d.ts" />`,
    });
  } finally {
    await declarations.close();
  }
}

async function promote(): Promise<void> {
  const backup = join(stagingRoot, "previous-dist");
  let hadDist = false;
  try { await rename(dist, backup); hadDist = true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  try { await rename(distRoot, dist); }
  catch (error) {
    if (hadDist) {
      try { await rename(backup, dist); }
      catch (restoreError) {
        preserveRecovery = true;
        throw new AggregateError([error, restoreError], `Could not replace or restore dist; previous dist is at ${backup}`);
      }
    }
    throw error;
  }
}

// Bun may emit an empty shared module for a type-only barrel. Remove it only
// after walking emitted JS imports from every public runtime entry.
const runtimeEntries = sourceEntries.map(name => name + ".js");
const validateRuntimeGraph = async (): Promise<void> => {
  const reachable = new Set<string>();
  const visit = async (file: string): Promise<void> => {
    const absolute = resolve(distRoot, file);
    if (reachable.has(absolute)) return;
    reachable.add(absolute);
    const source = ts.createSourceFile(file, await readFile(absolute, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const specifiers: string[] = [];
    const scan = (node: ts.Node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) specifiers.push(node.moduleSpecifier.text);
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require")) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) specifiers.push(node.arguments[0].text);
      ts.forEachChild(node, scan);
    };
    scan(source);
    for (const specifier of specifiers) {
      if (!specifier.startsWith(".")) continue;
      const target = resolve(dirname(absolute), specifier);
      const targetFromDist = relative(distRoot, target);
      if (isAbsolute(targetFromDist) || targetFromDist === ".." || targetFromDist.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`)) {
        throw new Error(`Relative import escapes dist: ${file} -> ${specifier}`);
      }
      await readFile(target);
      await visit(targetFromDist);
    }
  };
  for (const entry of runtimeEntries) await visit(entry);
  const declarationEntries = ["index.d.ts", "browser.d.ts", "server.d.ts", "service-worker.d.ts", "worker.d.ts", "assets.d.ts"];
  for (const entry of [...runtimeEntries, ...declarationEntries]) {
    await readFile(resolve(distRoot, entry));
  }
  for (const file of await readdir(distRoot)) {
    if (!/^index-[^/]+\.js$/.test(file)) continue;
    const absolute = resolve(distRoot, file);
    if ((await readFile(absolute, "utf8")).trim() === "// @bun" && !reachable.has(absolute)) await rm(absolute);
  }
};

try {
  await runBuilderPhases({
    "Runtime build": async () => {
      await mkdir(distRoot);
      const runtime = await Bun.build({
        entrypoints: sourceEntries.map(name => join(workspace, "src", name + ".ts")),
        outdir: distRoot,
        target: "bun",
        format: "esm",
        splitting: true,
        tsconfig: join(workspace, "tsconfig.json"),
        naming: { entry: "[name].[ext]", chunk: "[dir]/[name]-[hash].[ext]", asset: "[dir]/[name].[ext]" },
        jsx,
        emitDCEAnnotations: true,
        minify: buildMode === "production",
        loader: { ".css": "file" },
        throw: false,
      });
      if (!runtime.success) {
        const diagnostics = runtime.logs.map(log => log.message).join("\n");
        throw new Error(diagnostics || "Bun returned success: false without diagnostics.");
      }
    },
    "Declaration emission": emitDeclarations,
    "Declaration bundling": bundleDeclarations,
    "Asset declaration copy": () => Bun.write(join(distRoot, "assets.d.ts"), Bun.file(join(workspace, "src/assets.d.ts"))),
    "Runtime graph validation and cleanup": async () => { await validateRuntimeGraph(); await promote(); },
  });
} finally {
  try { if (!preserveRecovery) await rm(stagingRoot, { recursive: true, force: true }); }
  finally { await releaseLock(); }
}
