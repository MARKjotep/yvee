import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = await mkdtemp(join(tmpdir(), "yvee-build-modes-"));

async function filesUnder(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(relative(root, path));
    }
  };
  await visit(root);
  return files.sort();
}

async function snapshot(dir: string): Promise<Map<string, Buffer>> {
  const dist = join(dir, "dist");
  const result = new Map<string, Buffer>();
  for (const file of await filesUnder(dist)) result.set(file, await readFile(join(dist, file)));
  return result;
}

function assertSameOutput(expected: Map<string, Buffer>, actual: Map<string, Buffer>, label: string): void {
  assert.deepEqual([...actual.keys()], [...expected.keys()], `${label}: output file list differs`);
  for (const [file, bytes] of expected) {
    assert.deepEqual(actual.get(file), bytes, `${label}: ${file} differs`);
  }
}

async function checkDefineForwarding(): Promise<void> {
  const sourceDir = join(tempRoot, "define-fixture", "src");
  const outputDir = join(tempRoot, "define-fixture", "dist");
  await mkdir(sourceDir, { recursive: true });
  await writeFile(
    join(sourceDir, "entry.ts"),
    "declare const __YVEE_BUILD_SENTINEL__: string;\nexport const buildValue = __YVEE_BUILD_SENTINEL__;\n",
  );
  const built = await Bun.build({
    entrypoints: [join(sourceDir, "entry.ts")],
    outdir: outputDir,
    target: "bun",
    minify: false,
    define: { __YVEE_BUILD_SENTINEL__: JSON.stringify("replaced-by-bun-define") },
  });
  assert.ok(built.success, built.logs.map(String).join("\n"));
  const output = await readFile(join(outputDir, "entry.js"), "utf8");
  assert(output.includes('"replaced-by-bun-define"'), "Bun define should replace the fixture sentinel");
  assert(!output.includes("__YVEE_BUILD_SENTINEL__"), "Bun define should remove the fixture sentinel identifier");
}

async function checkBunExternalSourcemap(): Promise<void> {
  const sourceDir = join(tempRoot, "sourcemap-fixture", "src");
  const outputDir = join(tempRoot, "sourcemap-fixture", "dist");
  await mkdir(sourceDir, { recursive: true });
  const source = "export function mapProbe(value: string) { return value.toUpperCase(); }\n";
  await writeFile(join(sourceDir, "entry.ts"), source);
  const built = await Bun.build({
    entrypoints: [join(sourceDir, "entry.ts")],
    outdir: outputDir,
    target: "bun",
    minify: false,
    sourcemap: "external",
  });
  assert.ok(built.success, built.logs.map(String).join("\n"));
  const output = await readFile(join(outputDir, "entry.js"), "utf8");
  const map = JSON.parse(await readFile(join(outputDir, "entry.js.map"), "utf8")) as {
    sources?: string[];
    sourcesContent?: string[];
    mappings?: string;
  };
  assert.equal(map.sources?.length, 1, "external map should identify exactly one fixture source");
  assert.equal(
    await realpath(resolve(outputDir, map.sources![0])),
    await realpath(join(sourceDir, "entry.ts")),
    "external map should resolve to the original fixture source",
  );
  assert.deepEqual(map.sourcesContent, [source], "external map should include the original source text");
  assert(map.mappings && map.mappings.length > 0, "external map should contain generated-to-source mappings");
  assert.doesNotMatch(output, /sourceMappingURL=/, "external mode should not add an inline/linked map reference");
}

async function createWorkspace(name: string): Promise<string> {
  const workspace = join(tempRoot, name);
  await mkdir(workspace, { recursive: true });
  for (const file of [
    "builder.ts",
    "builder-phases.ts",
    "package.json",
    "tsconfig.json",
    "tsconfig.build.json",
  ]) {
    await cp(join(repoRoot, file), join(workspace, file));
  }
  await cp(join(repoRoot, "src"), join(workspace, "src"), { recursive: true });
  await Bun.write(
    join(workspace, "src/build-mode-probe.tsx"),
    'export const __yveeBuildModeProbe = <div data-build-mode="probe">probe</div>;\n',
  );
  await Bun.write(
    join(workspace, "src/index.ts"),
    await Bun.file(join(workspace, "src/index.ts")).text() +
      '\nexport { __yveeBuildModeProbe } from "./build-mode-probe";\n',
  );
  await symlink(join(repoRoot, "node_modules"), join(workspace, "node_modules"), "dir");
  return workspace;
}

async function build(name: string, mode?: string): Promise<{ workspace: string; output: Map<string, Buffer> }> {
  const workspace = await createWorkspace(name);
  const env = { ...process.env };
  if (mode === undefined) delete env.YVEE_BUILD_MODE;
  else env.YVEE_BUILD_MODE = mode;
  const child = spawn(process.execPath, ["builder.ts"], { cwd: workspace, env });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
  const exitCode = await new Promise<number | null>((resolveExit, reject) => {
    child.once("error", reject);
    child.once("close", resolveExit);
  });
  assert.equal(exitCode, 0, `${name}: build failed (exit ${exitCode})\n${stdout}\n${stderr}`);
  return { workspace, output: await snapshot(workspace).catch(error => {
    throw new Error(`${name}: build exited ${exitCode}\n${stdout}\n${stderr}\n${String(error)}`);
  }) };
}

try {
  await checkDefineForwarding();
  await checkBunExternalSourcemap();
  const developmentA = await build("development-a", "development");
  const developmentB = await build("development-b", "development");
  const productionA = await build("production-a", "production");
  const productionB = await build("production-b", "production");
  const defaultBuild = await build("default");

  for (const [label, workspace] of [
    ["development", developmentA.workspace],
    ["development", developmentB.workspace],
    ["production", productionA.workspace],
    ["production", productionB.workspace],
    ["default", defaultBuild.workspace],
  ] as const) {
    assert((await filesUnder(join(workspace, "dist"))).length > 0, `${label} build produced no output`);
  }
  assertSameOutput(developmentA.output, developmentB.output, "development repeat build");
  assertSameOutput(productionA.output, productionB.output, "production repeat build");
  assertSameOutput(productionA.output, defaultBuild.output, "default production build");

  const developmentJs = [...developmentA.output]
    .filter(([file]) => file.endsWith(".js"))
    .map(([, bytes]) => bytes.toString("utf8"))
    .join("\n");
  const productionJs = [...productionA.output]
    .filter(([file]) => file.endsWith(".js"))
    .map(([, bytes]) => bytes.toString("utf8"))
    .join("\n");
  const probeRegion = (output: string): string => {
    const marker = output.indexOf("data-build-mode");
    assert.notEqual(marker, -1, "built output should contain the JSX probe");
    return output.slice(Math.max(0, marker - 120), marker + 220);
  };
  const developmentProbe = probeRegion(developmentJs);
  const productionProbe = probeRegion(productionJs);
  assert.notEqual(developmentProbe, productionProbe, "development and production JSX probe transforms should differ");
  assert.match(developmentProbe, /jsxDEV\d*\([\s\S]*?,\s*undefined,\s*false,\s*undefined,\s*this\)/, "development JSX should retain jsxDEV debug arguments");
  assert.doesNotMatch(productionProbe, /jsxDEV\d*\(/, "production JSX should use the production runtime transform");
  assert(developmentProbe.includes("\n"), "development JSX output should retain readable formatting");
  assert(developmentJs.length > productionJs.length, "development build output should remain non-minified");
  const builderSource = await readFile(join(repoRoot, "builder.ts"), "utf8");
  assert.match(builderSource, /development:\s*buildMode === "development"/, "builder should enable development JSX only in development mode");
  assert.match(builderSource, /development:\s*buildMode === "development"[\s\S]*?minify:\s*buildMode === "production"/, "builder should pair development JSX with its mode-specific minifier");

  const invalid = await createWorkspace("invalid-mode");
  const invalidChild = spawn(process.execPath, ["builder.ts"], {
    cwd: invalid,
    env: { ...process.env, YVEE_BUILD_MODE: "preview" },
  });
  let invalidOutput = "";
  invalidChild.stdout.setEncoding("utf8").on("data", chunk => { invalidOutput += chunk; });
  invalidChild.stderr.setEncoding("utf8").on("data", chunk => { invalidOutput += chunk; });
  const invalidCode = await new Promise<number | null>((resolveExit, reject) => {
    invalidChild.once("error", reject);
    invalidChild.once("close", resolveExit);
  });
  assert.notEqual(invalidCode, 0, "invalid build mode should fail");
  assert.match(invalidOutput, /Invalid YVEE_BUILD_MODE.*development.*production/s, "invalid mode should explain accepted values");

  const lockPath = join(productionA.workspace, ".yvee-library-build.lock");
  const held = "12345\n";
  await writeFile(lockPath, held, { flag: "wx" });
  const denied = Bun.spawnSync([process.execPath, "builder.ts"], { cwd: productionA.workspace });
  assert.notEqual(denied.exitCode, 0, "a concurrent build should be rejected");
  assert.match(denied.stderr.toString(), /library build already holds/);
  assert.equal(await readFile(lockPath, "utf8"), held, "a rejected build must not remove another owner's lock");
  assertSameOutput(productionA.output, await snapshot(productionA.workspace), "locked output unchanged");
  await rm(lockPath);
  await writeFile(join(productionA.workspace, "src/index.ts"), "this is not valid TypeScript!");
  const failed = Bun.spawnSync([process.execPath, "builder.ts"], { cwd: productionA.workspace });
  assert.notEqual(failed.exitCode, 0, "a failed package build should be reported");
  assert.match(failed.stderr.toString(), /Runtime build failed/);
  assertSameOutput(productionA.output, await snapshot(productionA.workspace), "failed output unchanged");
  assert.equal(await Bun.file(lockPath).exists(), false, "failed build must release its own lock");

  console.log("Build checks passed (modes, determinism, concurrent lock, failure retention, define forwarding, external source maps).");
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
