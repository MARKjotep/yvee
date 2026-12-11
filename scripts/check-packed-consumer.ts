import { parseNpmPack } from "./npm-pack-json";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-consumer-"));
const build = join(scratch, "build");
const packDir = join(scratch, "pack");
const npmConsumer = join(scratch, "npm-consumer");
const bunConsumer = join(scratch, "bun-consumer");
const npmCache = join(scratch, "npm-cache");
const bunCache = join(scratch, "bun-cache");

function run(command: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  }
  return result.stdout;
}

async function json(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function filesBelow(path: string, prefix = ""): Promise<string[]> {
  const found: string[] = [];
  for (const item of await readdir(path, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) found.push(...await filesBelow(join(path, item.name), relative));
    else found.push(relative);
  }
  return found.sort();
}

function moduleSpecifiers(source: string, path: string): string[] {
  const script = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const found = new Set<string>();
  const add = (node: ts.Expression | undefined) => {
    if (node && ts.isStringLiteralLike(node)) found.add(node.text);
  };
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) add(node.moduleSpecifier as ts.Expression);
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) found.add(node.argument.literal.text);
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) add(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(script);
  for (const reference of script.referencedFiles) found.add(reference.fileName);
  return [...found];
}

function importsQt(specifier: string): boolean {
  return specifier === "@yvee/qt" || specifier.startsWith("@yvee/qt/") || /(?:^|\/)packages\/qt(?:\/|$)/.test(specifier);
}

function isSourceAlias(specifier: string): boolean {
  return specifier.startsWith("@/") || specifier === "src" || specifier.startsWith("src/") || specifier.startsWith("../src/");
}

function resolveArtifact(all: Set<string>, relative: string, kind: "runtime" | "declaration"): string | undefined {
  const declarationPeer = relative.replace(/\.(?:mjs|js|cjs)$/, ".d.ts");
  if (kind === "runtime" && /\.d\.(?:ts|mts|cts)$/.test(relative)) return undefined;
  const candidates = kind === "runtime"
    ? [relative, `${relative}.js`, `${relative}.mjs`, `${relative}.cjs`, `${relative}.css`, `${relative}.json`, `${relative}.png`, `${relative}.svg`, `${relative}.woff`, `${relative}.woff2`, `${relative}.wasm`, join(relative, "index.js")]
    : [/\.(?:mjs|js|cjs)$/.test(relative) ? declarationPeer : undefined, relative.endsWith(".d.ts") || relative.endsWith(".d.mts") || relative.endsWith(".d.cts") ? relative : undefined, `${relative}.d.ts`, `${relative}.d.mts`, `${relative}.d.cts`, join(relative, "index.d.ts")].filter((candidate): candidate is string => candidate !== undefined);
  return candidates.find(candidate => all.has(candidate));
}

type ExportNames = { runtime: string[]; declarations: string[] };

function sameNames(actual: Iterable<string>, expected: Iterable<string>): boolean {
  const actualNames = [...new Set(actual)].sort();
  const expectedNames = [...new Set(expected)].sort();
  return JSON.stringify(actualNames) === JSON.stringify(expectedNames);
}

function assertExportNames(label: string, actual: Iterable<string>, expected: Iterable<string>): void {
  const actualNames = [...new Set(actual)].sort();
  const expectedNames = [...new Set(expected)].sort();
  if (!sameNames(actualNames, expectedNames)) {
    const actualSet = new Set(actualNames);
    const expectedSet = new Set(expectedNames);
    const missing = expectedNames.filter(name => !actualSet.has(name));
    const extra = actualNames.filter(name => !expectedSet.has(name));
    throw new Error(`${label} export mismatch; missing: ${missing.join(", ") || "(none)"}; extra: ${extra.join(", ") || "(none)"}`);
  }
}

function checkExportComparisonNegatives(): void {
  for (const [actual, expected, message] of [
    [["kept"], ["kept", "missing"], "missing"],
    [["kept", "unexpected"], ["kept"], "extra"],
  ] as const) {
    let rejected = false;
    try { assertExportNames("fixture", actual, expected); }
    catch (error) {
      rejected = error instanceof Error && error.message.includes(`${message}:`);
    }
    if (!rejected) throw new Error(`Export comparison accepted an injected ${message} name`);
  }
  console.log("Export comparison negative checks passed: injected missing and extra names are rejected.");
}

function compilerExportNames(program: ts.Program, file: string): ExportNames {
  const source = program.getSourceFile(file);
  if (!source) throw new Error(`TypeScript program did not load export entry ${file}`);
  const moduleSymbol = program.getTypeChecker().getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`TypeScript could not resolve module exports for ${file}`);
  const checker = program.getTypeChecker();
  const symbols = checker.getExportsOfModule(moduleSymbol);
  return {
    runtime: symbols.filter(symbol => {
      const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
      return (target.flags & ts.SymbolFlags.Value) !== 0;
    }).map(symbol => symbol.getName()),
    declarations: symbols.map(symbol => symbol.getName()),
  };
}

async function emittedDeclarationNames(dist: string, relative: string): Promise<string[]> {
  const entry = join(dist, relative);
  const program = ts.createProgram([entry], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    skipLibCheck: true,
    types: [],
  });
  const source = program.getSourceFile(entry);
  if (!source) throw new Error(`TypeScript could not load emitted declaration entry ${relative}`);
  const moduleSymbol = program.getTypeChecker().getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`TypeScript could not resolve emitted declaration exports for ${relative}`);
  return program.getTypeChecker().getExportsOfModule(moduleSymbol).map(symbol => symbol.getName());
}

async function checkPackedExports(
  manifest: { exports: Record<string, { default: string; types: string }> },
  dist: string,
  sourceProgram: ts.Program,
): Promise<void> {
  const entries: Record<string, string> = {
    ".": "src/index.ts",
    "./browser": "src/browser.ts",
    "./server": "src/server.ts",
    "./service-worker": "src/service-worker.ts",
    "./worker": "src/worker.ts",
    "./jsx-runtime": "src/yvee/jsx-runtime.ts",
    "./jsx-dev-runtime": "src/yvee/jsx-runtime.ts",
  };
  const expectedSubpaths = Object.keys(entries).sort();
  const actualSubpaths = Object.keys(manifest.exports).sort();
  assertExportNames("package export map", actualSubpaths, expectedSubpaths);

  const sourceExports = new Map<string, ExportNames>();
  for (const [subpath, sourcePath] of Object.entries(entries)) {
    sourceExports.set(subpath, compilerExportNames(sourceProgram, resolve(root, sourcePath)));
  }

  for (const [subpath, entry] of Object.entries(manifest.exports)) {
    const source = sourceExports.get(subpath)!;
    const runtimePath = entry.default.slice("./dist/".length);
    const typesPath = entry.types.slice("./dist/".length);
    // A package subpath may intentionally reuse another subpath's declaration
    // target (both JSX aliases currently point at the root declaration file).
    // Validate the declaration artifact against the source entry represented
    // by that exact target, while runtime names follow the subpath's runtime.
    const declarationOwner = Object.entries(manifest.exports).find(([, mapped]) => mapped.types === entry.types)?.[0];
    if (!declarationOwner) throw new Error(`No package source mapping found for declaration target ${entry.types}`);
    const declarationSource = sourceExports.get(declarationOwner)!;
    const runtimeModule = await import(`${pathToFileURL(join(dist, runtimePath)).href}?export-check=${encodeURIComponent(subpath)}`) as Record<string, unknown>;
    const runtimeNames = Object.keys(runtimeModule);
    assertExportNames(`${subpath} packed runtime (${entry.default})`, runtimeNames, source.runtime);

    const declarationNames = await emittedDeclarationNames(dist, typesPath);
    assertExportNames(`${subpath} packed declarations (${entry.types}, source ${declarationOwner})`, declarationNames, declarationSource.declarations);
    console.log(`${subpath}: ${runtimeNames.length} runtime and ${declarationNames.length} declaration exports match source.`);
  }
}

async function reachableDistFiles(dist: string, roots: string[], kind: "runtime" | "declaration"): Promise<Set<string>> {
  const all = new Set(await filesBelow(dist));
  const seen = new Set<string>();
  const visit = async (relative: string): Promise<void> => {
    const target = resolveArtifact(all, relative, kind);
    if (!target) throw new Error(`Unresolved packed ${kind} import ${relative}`);
    if (seen.has(target)) return;
    seen.add(target);
    const source = await readFile(join(dist, target), "utf8");
    for (const specifier of moduleSpecifiers(source, target)) {
      if (isSourceAlias(specifier)) throw new Error(`Packed artifact ${target} contains a source alias: ${specifier}`);
      if (!specifier.startsWith(".")) continue;
      await visit(join(target, "..", specifier).replaceAll("\\", "/"));
    }
  };
  for (const root of roots) await visit(root);
  return seen;
}

function checkGraphNegatives(): void {
  const comment = moduleSpecifiers('// import "./comment-missing.js";\nconst text = "import(\'./string-missing.js\')";', "fixture.js");
  if (comment.length) throw new Error(`Comment/string fabricated imports: ${comment.join(", ")}`);
  for (const source of ['import "@/missing";', 'import("@/missing")', 'import "./peer.js";']) {
    const specs = moduleSpecifiers(source, "fixture.js");
    if (!specs.length) throw new Error(`Import scanner missed syntax: ${source}`);
    if (specs.some(isSourceAlias) !== source.includes("@/")) throw new Error(`Source alias detection failed: ${source}`);
  }
  const all = new Set(["entry.js", "entry.d.ts", "peer.d.ts"]);
  if (resolveArtifact(all, "peer", "runtime")) throw new Error("Runtime resolver accepted a declaration-only peer");
  if (resolveArtifact(all, "peer.d.ts", "runtime")) throw new Error("Runtime resolver accepted an explicit declaration import");
  if (resolveArtifact(new Set(["peer.js", "peer.d.ts"]), "peer.js", "declaration") !== "peer.d.ts") throw new Error("Declaration resolver did not select the declaration peer");
  if (resolveArtifact(new Set(["peer.js"]), "peer.js", "declaration")) throw new Error("Declaration resolver accepted a JavaScript artifact");
  if (resolveArtifact(new Set(["peer.d.ts"]), "peer.d.ts", "declaration") !== "peer.d.ts") throw new Error("Declaration resolver rejected an explicit declaration import");
  console.log("Import graph negative checks passed: comments/strings ignored, static/dynamic/side-effect aliases detected, declaration-only runtime peer rejected.");
}

function sourceMappingUrlReferences(source: string): number {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
  let references = 0;
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    const token = scanner.getToken();
    if (token !== ts.SyntaxKind.SingleLineCommentTrivia && token !== ts.SyntaxKind.MultiLineCommentTrivia) continue;
    if (/^(?:\/\/|\/\*)[#@]\s*sourceMappingURL=/.test(scanner.getTokenText())) references++;
  }
  return references;
}

function cssSourceMappingUrlReferences(source: string): number {
  let references = 0;
  let quote: "'" | '"' | undefined;
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (quote) {
      if (char === "\\") index++;
      else if (char === quote) quote = undefined;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char !== "/" || source[index + 1] !== "*") continue;
    const end = source.indexOf("*/", index + 2);
    const commentEnd = end < 0 ? source.length : end;
    const comment = source.slice(index, end < 0 ? end : end + 2);
    if (/^\/\*[\s\S]*?\*\/$/.test(comment) && /^\/\*[#@]\s*sourceMappingURL=/.test(comment)) references++;
    index = commentEnd + (end < 0 ? 0 : 1);
  }
  return references;
}

function sourceMapGateFailure(mapFiles: string[], referenceCount: number): string | undefined {
  if (referenceCount === 0 && mapFiles.length === 0) return undefined;
  return `Packed output contains ${referenceCount} sourceMappingURL references and ${mapFiles.length} .map artifacts${mapFiles.length ? ` (${mapFiles.join(", ")})` : ""}`;
}

function checkSourceMapAuditNegatives(): void {
  if (sourceMappingUrlReferences("const text = '//# sourceMappingURL=not-a-comment';")) {
    throw new Error("Source-map audit counted a sourceMappingURL inside a string");
  }
  if (sourceMappingUrlReferences("//# sourceMappingURL=one.map\n/*@ sourceMappingURL=two.map */") !== 2) {
    throw new Error("Source-map audit did not count each sourceMappingURL reference");
  }
  if (sourceMappingUrlReferences("declare const text: '//# sourceMappingURL=not-a-comment';\n//# sourceMappingURL=types.d.ts.map") !== 1) {
    throw new Error("Declaration source-map audit did not count its comment or ignored a string literal");
  }
  if (cssSourceMappingUrlReferences('.icon { content: "/*# sourceMappingURL=not-a-comment */"; }\n/*# sourceMappingURL=styles.css.map */') !== 1) {
    throw new Error("CSS source-map audit did not count its comment or ignored a string literal");
  }
  const syntheticCases: [string[], number][] = [
    [["index.js.map"], 0],
    [[], sourceMappingUrlReferences("//# sourceMappingURL=index.js.map")],
    [[], sourceMappingUrlReferences("//# sourceMappingURL=index.d.ts.map")],
    [[], cssSourceMappingUrlReferences("/*# sourceMappingURL=index.css.map */")],
  ];
  for (const [mapFiles, referenceCount] of syntheticCases) {
    if (!sourceMapGateFailure(mapFiles, referenceCount)) {
      throw new Error("Source-map gate accepted a synthetic positive example");
    }
  }
  console.log("Source-map gate checks passed: JS/declaration/CSS references counted; string literals ignored; synthetic .map and sourceMappingURL positives rejected.");
}

checkGraphNegatives();
checkSourceMapAuditNegatives();
checkExportComparisonNegatives();

try {
  await Promise.all([mkdir(build), mkdir(packDir), mkdir(npmConsumer), mkdir(bunConsumer), mkdir(npmCache), mkdir(bunCache)]);

  // The builder only needs these inputs. Building in this copy keeps dist/ out
  // of the tracked workspace and the node_modules link provides installed tools.
  for (const path of [
    "package.json", "builder.ts", "tsconfig.json", "tsconfig.build.json",
    "builder-phases.ts",
    "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli",
  ]) {
    await cp(join(root, path), join(build, path), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");
  run("bun", ["run", "build"], build);

  const dryRun = parseNpmPack(run("npm", ["pack", "--dry-run", "--ignore-scripts", "--json", "--cache", npmCache], build)) as {
    files: Array<{ path: string }>;
  }[];
  const paths = dryRun[0]?.files.map((file) => file.path).sort() ?? [];
  const distFiles = await filesBelow(join(build, "dist"));
  const javascriptFiles = distFiles.filter((path) => /\.(?:c|m)?js$/.test(path));
  const declarationFiles = distFiles.filter((path) => /\.d\.(?:ts|mts|cts)$/.test(path));
  const cssFiles = distFiles.filter((path) => /\.css$/i.test(path));
  let sourceMapReferenceCount = 0;
  for (const path of [...javascriptFiles, ...declarationFiles]) {
    const source = await readFile(join(build, "dist", path), "utf8");
    sourceMapReferenceCount += sourceMappingUrlReferences(source);
  }
  for (const path of cssFiles) {
    const source = await readFile(join(build, "dist", path), "utf8");
    sourceMapReferenceCount += cssSourceMappingUrlReferences(source);
  }
  const mapFiles = distFiles.filter((path) => /\.map$/.test(path));
  console.log(`Source-map output audit: ${javascriptFiles.length} JavaScript, ${declarationFiles.length} declaration, and ${cssFiles.length} CSS artifacts scanned; ${sourceMapReferenceCount} sourceMappingURL references; ${mapFiles.length} .map artifacts.`);
  const sourceMapFailure = sourceMapGateFailure(mapFiles, sourceMapReferenceCount);
  if (sourceMapFailure) throw new Error(sourceMapFailure);
  const cliPaths = [
    "browser-build.ts", "build.ts", "cli.ts", "commands.ts", "dev.ts", "mirrored.ts", "prerender.ts", "yvee.config.schema.json",
    "starter/README.md", "starter/browser.ts", "starter/lazy-view.tsx", "starter/routes.tsx",
    "starter/server.ts", "starter/style.css", "starter/tsconfig.json", "starter/yvee.config.json",
  ].map(path => `tools/yvee-cli/${path}`);
  const expectedPaths = ["LICENSE", "README.md", "package.json", ...distFiles.map(path => `dist/${path}`), ...cliPaths].sort();
  if (JSON.stringify(paths) !== JSON.stringify(expectedPaths)) {
    throw new Error(`Unexpected package contents. Expected ${expectedPaths.join(", ")}, got ${paths.join(", ")}`);
  }
  const manifest = JSON.parse(await readFile(join(build, "package.json"), "utf8")) as { exports: Record<string, { default: string; types: string }> };
  if (![".", "./browser", "./server", "./service-worker", "./worker", "./jsx-runtime", "./jsx-dev-runtime"].every(path => manifest.exports[path])) {
    throw new Error(`Missing expected package export: ${Object.keys(manifest.exports).join(", ")}`);
  }
  const exports = Object.entries(manifest.exports);
  const exportTargets = exports.flatMap(([, entry]) => [entry.default, entry.types]);
  for (const target of exportTargets) {
    if (!target || !target.startsWith("./dist/")) throw new Error(`Invalid export target ${target}`);
    try { await readFile(join(build, target)); } catch { throw new Error(`Missing export target ${target}`); }
  }
  const sourceConfigPath = join(root, "tsconfig.source.json");
  const sourceConfig = ts.readConfigFile(sourceConfigPath, ts.sys.readFile);
  if (sourceConfig.error) throw new Error(`Could not read ${sourceConfigPath}: ${ts.flattenDiagnosticMessageText(sourceConfig.error.messageText, "\n")}`);
  const parsedSourceConfig = ts.parseJsonConfigFileContent(sourceConfig.config, ts.sys, root, undefined, sourceConfigPath);
  if (parsedSourceConfig.errors.length) {
    throw new Error(`Could not parse ${sourceConfigPath}: ${parsedSourceConfig.errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, "\n")).join("; ")}`);
  }
  const sourceProgram = ts.createProgram(parsedSourceConfig.fileNames, parsedSourceConfig.options);
  for (const file of sourceProgram.getSourceFiles()) {
    if (sourceProgram.isSourceFileDefaultLibrary(file) || sourceProgram.isSourceFileFromExternalLibrary(file)) continue;
    if (file.fileName.startsWith(join(root, "packages", "qt")) || moduleSpecifiers(file.text, file.fileName).some(importsQt)) {
      throw new Error(`Yvee source must be independent of @yvee/qt: ${file.fileName}`);
    }
  }
  await checkPackedExports(manifest, join(build, "dist"), sourceProgram);
  const runtimeRoots = exports.map(([, entry]) => entry.default.slice("./dist/".length));
  const declarationRoots = exports.map(([, entry]) => entry.types.slice("./dist/".length));
  const runtimeReachable = await reachableDistFiles(join(build, "dist"), runtimeRoots, "runtime");
  const declarationReachable = await reachableDistFiles(join(build, "dist"), declarationRoots, "declaration");
  for (const path of distFiles) {
    const closure = /\.d\.(?:ts|mts|cts)$/.test(path) ? declarationReachable : runtimeReachable;
    if (!closure.has(path)) throw new Error(`Stale or unreferenced dist artifact: ${path}`);
  }
  for (const path of [...runtimeReachable, ...declarationReachable]) {
    const source = await readFile(join(build, "dist", path), "utf8");
    const specifiers = moduleSpecifiers(source, path);
    if (specifiers.some(isSourceAlias)) throw new Error(`Packed artifact ${path} contains a source alias or source-tree import`);
    if (specifiers.some(importsQt)) throw new Error(`Packed artifact ${path} imports @yvee/qt`);
  }
  const packed = parseNpmPack(run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", packDir, "--cache", npmCache], build)) as {
    filename: string;
    files: Array<{ path: string }>;
  }[];
  const tarball = join(packDir, packed[0]!.filename);

  const tsConfig = {
    compilerOptions: {
      target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext",
      strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true,
      noEmit: true, skipLibCheck: true, lib: ["ES2022", "DOM"],
      jsx: "react-jsx", jsxImportSource: "yvee",
    },
    files: ["./consumer.auto.tsx"],
  };
  const fixture = `import { DOM, dom, type DOMAttr, type DOMComponent } from "yvee";
import { Fragment, jsx } from "yvee/jsx-runtime";
import type { JSX as YveeJSX } from "yvee/jsx-runtime";

declare module "yvee/jsx-runtime" {
  namespace JSX {
    interface IntrinsicElements { "automatic-meter": { value: number } }
  }
}

type BoxProps<T> = { value: T; ref?: DOMAttr["ref"] };
function Box<T>(props: BoxProps<T>, ...children: DOMComponent[]) {
  const value: T = props.value;
  return <section ref={props.ref} data-value={String(value)}>{children}</section>;
}
const numberBox = <Box value={42}><button disabled={false} aria-label="OK" /></Box>;
const text: string = String(numberBox);
const fragment = <><div id="supported" /><input value="typed" /></>;
const valid = <button on={{ click: (event: MouseEvent) => event.preventDefault() }} />;
const custom = <automatic-meter value={10} />;
const typedAttrs: YveeJSX.IntrinsicElements["div"] = { "data-count": 3, "aria-label": "count" };
// @ts-expect-error Generic component props retain their value type.
const wrong = <Box<number> value="nope" />;
// @ts-expect-error Required component props remain required.
const missing = <Box<number> />;
// @ts-expect-error Consumer-augmented automatic elements keep declared prop types.
const invalidCustom = <automatic-meter value="ten" />;
// @ts-expect-error Unknown automatic intrinsic tags remain errors.
const unknownTag = <automatic-unknown any={{}} />;
// @ts-expect-error Intrinsic data attributes are narrow in typed attribute objects.
const invalidData = { "data-count": { value: 3 } } satisfies YveeJSX.IntrinsicElements["div"];
const ref: DOMAttr["ref"] = undefined;
void [text, fragment, valid, custom, typedAttrs, wrong, missing, invalidCustom, unknownTag, invalidData, ref, dom, Fragment, jsx, DOM];
`;
  const { jsxImportSource: _automaticSource, ...classicBaseOptions } = tsConfig.compilerOptions;
  const classicConfig = {
    ...tsConfig,
    compilerOptions: {
      ...classicBaseOptions,
      jsx: "react", jsxFactory: "dom", jsxFragmentFactory: "frag",
    },
    files: ["./consumer.classic.tsx"],
  };
  const classicFixture = `import { DOM, dom, frag, type DOMAttr, type DOMComponent } from "yvee";
declare module "yvee" {
  namespace dom {
    namespace JSX {
      interface IntrinsicElements { "classic-meter": { value: number } }
    }
  }
}
type ItemProps<T> = { value: T; ref?: DOMAttr["ref"] };
function Item<T>(props: ItemProps<T>, ...children: DOMComponent[]) {
  return <p ref={props.ref} data-value={String(props.value)}>{children}</p>;
}
const item = <Item<number> value={3}><span title="child" /></Item>;
const group = <><div data-mode="classic" /></>;
const custom = <classic-meter value={10} />;
// @ts-expect-error Generic classic components reject an invalid value type.
const invalid = <Item<number> value="three" />;
// @ts-expect-error Classic custom-element props stay typed.
const invalidCustom = <classic-meter value="ten" />;
// @ts-expect-error Undeclared classic intrinsic tags stay rejected.
const unknown = <classic-unknown value={10} />;
void [item, group, custom, invalid, invalidCustom, unknown, dom, frag, DOM];
`;
  for (const consumer of [npmConsumer, bunConsumer]) {
    await cp(join(root, "type-tests", "worker-browser.ts"), join(consumer, "worker-browser.mts"));
    await cp(join(root, "type-tests", "worker-host.ts"), join(consumer, "worker-host.mts"));
    await cp(join(root, "type-tests", "service-worker.ts"), join(consumer, "service-worker.mts"));
    await writeFile(join(consumer, "consumer.auto.tsx"), fixture);
    await writeFile(join(consumer, "consumer.classic.tsx"), classicFixture);
    await cp(join(root, "type-tests", "platform-entries", "platform.node.ts.fixture"), join(consumer, "platform.node.mts"));
    await cp(join(root, "type-tests", "platform-entries", "platform.bundler.ts.fixture"), join(consumer, "platform.bundler.ts"));
    await json(join(consumer, "tsconfig.json"), {
      compilerOptions: { jsx: "react-jsx", jsxImportSource: "yvee" },
    });
    await json(join(consumer, "tsconfig.auto.json"), tsConfig);
    await json(join(consumer, "tsconfig.classic.json"), classicConfig);
    for (const [name, lib] of [["worker-browser", "DOM"], ["worker-host", "WebWorker"]] as const) {
      await json(join(consumer, `tsconfig.${name}.json`), {
        compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, noEmit: true, skipLibCheck: false, types: [], lib: ["ES2022", lib] },
        files: [`./${name}.mts`],
      });
    }
    await json(join(consumer, "tsconfig.service-worker.json"), {
      compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, noEmit: true, skipLibCheck: true, lib: ["ES2022", "DOM"] },
      files: ["./service-worker.mts"],
    });
    await json(join(consumer, "tsconfig.platform-node.json"), {
      compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, skipLibCheck: true, lib: ["ES2022", "DOM"] },
      files: ["./platform.node.mts"],
    });
    await json(join(consumer, "tsconfig.platform-bundler.json"), {
      compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, skipLibCheck: true, lib: ["ES2022", "DOM"] },
      files: ["./platform.bundler.ts"],
    });
  }

  await json(join(npmConsumer, "package.json"), { name: "yvee-npm-consumer", private: true, type: "module", dependencies: { yvee: `file:${tarball}` } });
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--cache", npmCache], npmConsumer);
  await json(join(bunConsumer, "package.json"), { name: "yvee-bun-consumer", private: true, type: "module", dependencies: { yvee: `file:${tarball}` } });
  run("bun", ["install", "--offline", `--cache-dir=${bunCache}`], bunConsumer);

  const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
  for (const consumer of [npmConsumer, bunConsumer]) {
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.auto.json"], consumer);
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.classic.json"], consumer);
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.service-worker.json"], consumer);
    for (const name of ["worker-browser", "worker-host"]) run("bun", ["run", tsc, "--noEmit", "-p", `tsconfig.${name}.json`], consumer);
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.platform-node.json"], consumer);
    run("bun", ["run", tsc, "--noEmit", "-p", "tsconfig.platform-bundler.json"], consumer);
  }

  const packageJson = JSON.parse(await readFile(join(build, "package.json"), "utf8")) as {
    exports: Record<string, { default: string; types: string }>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  for (const dependencies of [packageJson.dependencies, packageJson.devDependencies, packageJson.optionalDependencies, packageJson.peerDependencies]) {
    if (dependencies && Object.hasOwn(dependencies, "@yvee/qt")) throw new Error("Yvee must not declare a dependency on @yvee/qt");
  }
  if (packageJson.dependencies?.dompurify) throw new Error("DOMPurify must not be a packed runtime dependency");
  if (packageJson.devDependencies?.dompurify !== "3.5.0") throw new Error("The sanitizer fixture must use the reviewed DOMPurify 3.5.0 dev dependency");
  for (const path of runtimeReachable) {
    const source = await readFile(join(build, "dist", path), "utf8");
    if (moduleSpecifiers(source, path).some(specifier => specifier === "dompurify" || specifier.startsWith("dompurify/"))) {
      throw new Error(`Packed runtime graph unexpectedly imports DOMPurify from ${path}`);
    }
  }
  for (const [subpath, entry] of Object.entries(packageJson.exports)) {
    if (!entry.default || !entry.types) throw new Error(`Incomplete export ${subpath}`);
  }
  const runtimeCheck = `import assert from "node:assert/strict";
import * as root from "yvee";
import * as runtime from "yvee/jsx-runtime";
import * as devRuntime from "yvee/jsx-dev-runtime";
import { BrowserYvee } from "yvee/browser";
import { ServerYvee } from "yvee/server";
import { registerServiceWorker, serveOffline } from "yvee/service-worker";
import { workerClient, serveWorker } from "yvee/worker";
assert.equal(typeof workerClient, "function");
assert.equal(typeof serveWorker, "function");
await assert.rejects(workerClient(() => { throw new Error("factory called"); }).call("missing", null), /browser window/);
assert.equal(typeof registerServiceWorker, "function");
assert.equal(typeof serveOffline, "function");
assert.equal(await registerServiceWorker("/sw.js", { scope: "/" }), undefined);
const [fromRoot, fromRuntime] = await Promise.all([
  root.dom("div", { id: "root" }), runtime.jsx("div", { id: "runtime" }),
]);
assert.ok(fromRoot instanceof root.DOM);
assert.ok(fromRuntime instanceof root.DOM);
assert.equal((await import("yvee/browser")).Page, root.Page);
assert.equal((await import("yvee/server")).Page, root.Page);
assert.equal((await import("yvee/browser")).State, root.State);
assert.equal((await import("yvee/server")).State, root.State);
assert.equal((await import("yvee/browser")).DOM, root.DOM);
assert.equal((await import("yvee/server")).DOM, root.DOM);
assert.equal((await import("yvee/browser")).page, root.page);
assert.equal((await import("yvee/server")).page, root.page);
assert.equal((await import("yvee/browser")).route, root.route);
assert.equal((await import("yvee/server")).route, root.route);
assert.equal((await import("yvee/server")).ServerOutputLimitError, root.ServerOutputLimitError);
assert.equal(typeof new BrowserYvee().mount, "function");
assert.equal(typeof new ServerYvee().server, "function");
const limited = new ServerYvee().server({ maxOutputBytes: 1 });
await assert.rejects(limited({ url: "/" }), error =>
  error instanceof root.ServerOutputLimitError &&
  error.name === "ServerOutputLimitError" &&
  error.maxOutputBytes === 1,
);
class SharedRoute extends root.Page {}
root.page("/shared")(SharedRoute);
const browserApp = new BrowserYvee();
const serverApp = new ServerYvee();
browserApp.register(SharedRoute);
serverApp.register(SharedRoute);
assert.deepEqual(browserApp.listPaths(), ["/shared"]);
assert.deepEqual(serverApp.listPaths(), ["/shared"]);
assert.equal(runtime.jsxDEV, devRuntime.jsxDEV);
assert.equal(typeof runtime.jsxs, "function");
assert.equal(typeof runtime.Fragment, "function");
`;
  const bunJsxSmoke = `import assert from "node:assert/strict";
import { renderDom } from "yvee";
import { Page, route, ServerYvee } from "yvee/server";
class Home extends Page { override body() { return <main><h1>packed server JSX</h1><p>platform SSR</p></main>; } }
route("/")(Home);
const app = new ServerYvee({ id: "packed-ssr" });
app.register(Home);
const html = await app.renderHTML("/");
assert.match(html, /<h1>packed server JSX<\\/h1>/);
assert.match(html, /<p>platform SSR<\\/p>/);
const rendered = await renderDom(<main><h1>packed JSX</h1><p data-mode="bun">works</p></main>);
assert.match(rendered.ctx, /<h1>packed JSX<\\/h1>/);
assert.match(rendered.ctx, /<p data-mode="bun">works<\\/p>/);
`;
  await writeFile(join(npmConsumer, "runtime-check.mjs"), runtimeCheck);
  await writeFile(join(bunConsumer, "runtime-check.mjs"), runtimeCheck);
  await writeFile(join(npmConsumer, "jsx-smoke.tsx"), bunJsxSmoke);
  await writeFile(join(bunConsumer, "jsx-smoke.tsx"), bunJsxSmoke);
  run("node", ["runtime-check.mjs"], npmConsumer);
  run("bun", ["run", "runtime-check.mjs"], bunConsumer);
  run("bun", ["run", "--bun", "jsx-smoke.tsx"], bunConsumer);
  run("bun", ["run", "--bun", "jsx-smoke.tsx"], bunConsumer, {
    ...process.env,
    NODE_ENV: "production",
  });

  console.log(`Packed consumer gate passed. Tarball files: ${packed[0]!.files.map((file) => file.path).sort().join(", ")}`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
