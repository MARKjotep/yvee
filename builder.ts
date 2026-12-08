import { Roll, Oven } from "@xyrah/oven";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import ts from "typescript";
import { dirname, isAbsolute, relative, resolve } from "node:path";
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
const Ov = new Oven({
  files: ["./index.ts", "./browser.ts", "./server.ts", "./service-worker.ts", "./worker.ts", "./jsx-runtime.ts"],
  external: [],
  jsx,
  build: { emitDCEAnnotations: true },
  minify: buildMode === "production"
    ? { identifiers: true, whitespace: true, syntax: true }
    : { identifiers: false, whitespace: false, syntax: false },
});

const RP = new Roll({
  input: {
    index: "./index.d.ts",
    browser: "./browser.d.ts",
    server: "./server.d.ts",
    "service-worker": "./service-worker.d.ts",
    worker: "./worker.d.ts",
  },
}).paths({
  "@": "",
});

// Bun may emit an empty shared module for a type-only barrel. Remove it only
// after walking emitted JS imports from every public runtime entry.
const runtimeEntries = ["index.js", "browser.js", "server.js", "service-worker.js", "worker.js", "jsx-runtime.js"];
const distRoot = resolve("./dist");
const validateRuntimeGraph = async (): Promise<void> => {
  const reachable = new Set<string>();
  const visit = async (file: string): Promise<void> => {
    const absolute = resolve("./dist", file);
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
  for (const file of await readdir("./dist")) {
    if (!/^index-[^/]+\.js$/.test(file)) continue;
    const absolute = resolve("./dist", file);
    if ((await readFile(absolute, "utf8")).trim() === "// @bun" && !reachable.has(absolute)) await rm(absolute);
  }
};

await runBuilderPhases({
  "Runtime build": async () => {
    await Ov.clear();
    const runtime = await Ov.buildResult();
    if (!runtime.success) {
      const diagnostics = runtime.logs.map(log => log.message).join("\n");
      throw new Error(diagnostics || "Bun returned success: false without diagnostics.");
    }
  },
  "Declaration emission": async () => {
    await mkdir("./types", { recursive: true });
    await RP.tscResult({ clear: true, path: "./tsconfig.build.json" });
  },
  "Declaration bundling": async () => {
    await RP.outputResult({
      dir: "./dist",
      format: "esm",
      entryFileNames: "[name].d.ts",
      chunkFileNames: "chunks/[name]-[hash].d.ts",
      banner: chunk => `/// <reference path="${chunk.fileName.includes("/") ? "../" : "./"}assets.d.ts" />`,
    });
  },
  "Asset declaration copy": async () => {
    await Bun.write("./dist/assets.d.ts", Bun.file("./src/assets.d.ts"));
  },
  "Runtime graph validation and cleanup": validateRuntimeGraph,
});
// await Ov.watch();
