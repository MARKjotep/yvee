import {
  missingRequiredSupportFiles,
  scanFences,
  validateMappings,
  type Fence,
  type ModuleMapping,
} from "./doc-example-sync";

const root = new URL("..", import.meta.url).pathname;
const docsExamples = `${root}/type-tests/docs-examples`;
const failures: string[] = [];
const sourceFiles = [
  "README.md",
  ...Array.from(new Bun.Glob("**/*.md").scanSync({ cwd: `${root}/docs` }))
    .map((path) => `docs/${path}`)
    .sort(),
];
const fences: Fence[] = [];
const unsupported: Array<{ source: string; line: number; language: string }> = [];

for (const source of sourceFiles) {
  const file = Bun.file(`${root}/${source}`);
  if (!(await file.exists())) {
    failures.push(`Missing documentation source: ${source}`);
    continue;
  }
  const scan = scanFences(source, await file.text());
  fences.push(...scan.fences);
  unsupported.push(...scan.unsupported);
  failures.push(...scan.failures);
}

function fixtureBody(text: string, path: string): string | undefined {
  const startMarker = "// @docs-example-body-start\n";
  const endMarker = "\n// @docs-example-body-end";
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0 || text.indexOf(startMarker, start + 1) >= 0) {
    failures.push(`${path}: expected exactly one source-body marker pair`);
    return undefined;
  }
  return text.slice(start + startMarker.length, end);
}

const filePaths = Array.from(
  new Bun.Glob("**/*").scanSync({ cwd: docsExamples }),
).sort();
const fixturePaths = filePaths.filter((path) => path.endsWith(".ts") || path.endsWith(".tsx"));
const explicitSupport = new Set([
  "fences/app.ts",
  "fences/static/favicon.d.svg.ts",
  "native-forms.tsx",
]);
const supportingAsset = "fences/static/favicon.svg";
for (const supportPath of [...explicitSupport, supportingAsset]) {
  if (!filePaths.includes(supportPath)) {
    failures.push(...missingRequiredSupportFiles(filePaths, [supportPath]));
  }
}
const unexpectedFiles = filePaths.filter(
  (path) =>
    !fixturePaths.includes(path) &&
    !explicitSupport.has(path) &&
    path !== supportingAsset,
);
for (const path of unexpectedFiles) {
  failures.push(`Unaccounted documentation fixture file: ${path}`);
}

const mappings: ModuleMapping[] = [];
for (const path of fixturePaths) {
  if (explicitSupport.has(path)) continue;
  const fullPath = `${docsExamples}/${path}`;
  const text = await Bun.file(fullPath).text();
  const metadata = text.match(/^\/\/ @docs-example source=(\S+) fence=(\d+) part=(\S+)\r?$/m);
  if (!metadata) {
    failures.push(`${path}: missing source mapping metadata`);
    continue;
  }
  const body = fixtureBody(text, path);
  if (body === undefined) continue;
  mappings.push({
    source: metadata[1] ?? "",
    ordinal: Number(metadata[2]),
    part: metadata[3] ?? "",
    path,
    body,
  });
}

failures.push(...validateMappings(fences, mappings));

const moduleCount = mappings.length;
if (failures.length) {
  console.error("Documentation example source/fixture synchronization failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

const declarations = `${root}/dist/index.d.ts`;
if (!(await Bun.file(declarations).exists())) {
  console.error("Missing dist/index.d.ts; run `bun run build` before this check.");
  process.exit(1);
}

const compileFiles = fixturePaths.map((path) => `${docsExamples}/${path}`);
const result = Bun.spawnSync(
  [
    process.execPath,
    "node_modules/typescript/bin/tsc",
    "--noEmit",
    "--strict",
    "--target",
    "ESNext",
    "--module",
    "ESNext",
    "--moduleResolution",
    "bundler",
    "--jsx",
    "react-jsx",
    "--jsxImportSource",
    "yvee",
    "--lib",
    "ESNext,DOM",
    "--typeRoots",
    "node_modules/@types",
    "--exactOptionalPropertyTypes",
    "--noUncheckedIndexedAccess",
    "--noImplicitReturns",
    "--noFallthroughCasesInSwitch",
    "--verbatimModuleSyntax",
    "--allowArbitraryExtensions",
    "--skipLibCheck",
    ...compileFiles,
  ],
  { cwd: root, stdout: "inherit", stderr: "inherit" },
);

if (result.exitCode !== 0) process.exit(result.exitCode ?? 1);
console.log(
  `Synchronized and compiled ${fences.length} TypeScript/TSX fences across ${moduleCount} modules; ${unsupported.length} other language fences are outside this TypeScript gate.`,
);
for (const source of sourceFiles) {
  const current = fences.filter((fence) => fence.source === source);
  if (current.length) {
    console.log(
      `- compiled source: ${source}:${current.map((fence) => `${fence.line} (${fence.language})`).join(", ")}`,
    );
  }
}
for (const { source, line, language } of unsupported) {
  console.log(`- excluded non-TypeScript fence: ${source}:${line} (${language})`);
}
