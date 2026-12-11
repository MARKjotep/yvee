import { parseNpmPack } from "./npm-pack-json";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type MetaInput = { bytesInOutput: number };
type MetaOutput = { bytes: number; inputs: Record<string, MetaInput> };
type Metafile = { outputs: Record<string, MetaOutput> };
type BuildResult = { success: boolean; logs: Array<{ message: string }>; metafile?: Metafile; outputs: Array<{ path: string; kind: string; text(): Promise<string> }> };

const root = resolve(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "yvee-packed-integration-"));
const buildDir = join(scratch, "build");
const packDir = join(scratch, "pack");
const packCache = join(scratch, "npm-cache");
const pkg = join(scratch, "node_modules", "yvee");
const out = join(scratch, "out");
const normalized = (path: string) => path.replaceAll("\\", "/");

function run(command: string, args: string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env: { ...process.env, npm_config_offline: "true", npm_config_audit: "false", npm_config_fund: "false", BUN_CONFIG_NO_CLEAR_TERMINAL: "1" } });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  return result.stdout;
}

function contributedInputs(graph: Metafile): Map<string, number> {
  const inputs = new Map<string, number>();
  for (const output of Object.values(graph.outputs)) {
    for (const [input, record] of Object.entries(output.inputs)) {
      if (record.bytesInOutput <= 0) continue;
      const key = normalized(input);
      inputs.set(key, (inputs.get(key) ?? 0) + record.bytesInOutput);
    }
  }
  return inputs;
}

async function build(name: string): Promise<{ inputs: Map<string, number>; bytes: number }> {
  const result = await Bun.build({
    entrypoints: [join(scratch, "consumer", `${name}.ts`)],
    outdir: join(out, name),
    target: "bun",
    format: "esm",
    splitting: false,
    minify: true,
    sourcemap: "none",
    metafile: true,
    packages: "bundle",
  }) as BuildResult;
  if (!result.success || !result.metafile) throw new Error(`${name} graph build failed: ${result.logs.map(log => log.message).join("\n")}`);
  const inputs = contributedInputs(result.metafile);
  if (!inputs.size) throw new Error(`${name} graph has no emitted input attribution`);
  const packageInputs = [...inputs.keys()].filter(path => path.includes("/node_modules/yvee/dist/"));
  if (!packageInputs.length) throw new Error(`${name} graph did not resolve the copied package artifact: ${[...inputs.keys()].join(", ")}`);
  const bytes = Object.values(result.metafile.outputs).reduce((total, item) => total + item.bytes, 0);
  return { inputs, bytes };
}

try {
  await Promise.all([mkdir(buildDir), mkdir(packDir), mkdir(packCache), mkdir(join(scratch, "node_modules")), mkdir(join(scratch, "consumer")), mkdir(out)]);
  await cp(join(root, "test/build/packed-integration", "minimal.ts"), join(scratch, "consumer", "minimal.ts"));
  await cp(join(root, "test/build/packed-integration", "integrated.ts"), join(scratch, "consumer", "integrated.ts"));

  // Build in a disposable copy so the checked-in dist and all user work stay untouched.
  for (const path of ["package.json", "builder.ts", "builder-phases.ts", "tsconfig.json", "tsconfig.build.json", "src", "README.md", "LICENSE", ".npmignore", "tools/yvee-cli"]) {
    await cp(join(root, path), join(buildDir, path), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(buildDir, "node_modules"), "dir");
  run("bun", ["run", "build"], buildDir);

  const packed = parseNpmPack(run("npm", ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", packDir, "--cache", packCache], buildDir)) as Array<{ filename: string; files: Array<{ path: string }> }>;
  const tarball = join(packDir, packed[0]!.filename);
  await mkdir(pkg, { recursive: true });
  run("tar", ["-xzf", tarball, "-C", pkg, "--strip-components=1"], scratch);

  const manifest = JSON.parse(await readFile(join(pkg, "package.json"), "utf8")) as { exports: Record<string, { default: string; types?: string }> };
  const missingTargets: string[] = [];
  for (const [name, target] of Object.entries(manifest.exports)) {
    for (const path of [target.default, target.types].filter((value): value is string => Boolean(value))) {
      try { await readFile(join(pkg, path)); }
      catch { missingTargets.push(`${name} -> ${path}`); }
    }
  }

  const minimal = await build("minimal");
  const integrated = await build("integrated");
  run("bun", [join(out, "integrated", "integrated.js")], scratch);

  const minimalPackageInputs = [...minimal.inputs.keys()].filter(path => path.includes("/node_modules/yvee/dist/"));
  const integratedPackageInputs = [...integrated.inputs.keys()].filter(path => path.includes("/node_modules/yvee/dist/"));
  const shared = minimalPackageInputs.filter(path => integratedPackageInputs.includes(path));
  const granular = minimalPackageInputs.length > 1 || integratedPackageInputs.length > 1;

  console.log(`Package artifact: fresh offline tarball ${packed[0]!.filename} (${packed[0]!.files.length} files)`);
  console.log(`Declared exports: ${Object.keys(manifest.exports).join(", ")}`);
  console.log(`Missing export targets: ${missingTargets.length ? missingTargets.join("; ") : "none"}`);
  console.log(`Minimal output: ${minimal.bytes} bytes; package inputs: ${minimalPackageInputs.join(", ")}; contributions: ${JSON.stringify(Object.fromEntries(minimalPackageInputs.map(path => [path, minimal.inputs.get(path)])))}.`);
  console.log(`Integrated output: ${integrated.bytes} bytes; package inputs: ${integratedPackageInputs.join(", ")}; contributions: ${JSON.stringify(Object.fromEntries(integratedPackageInputs.map(path => [path, integrated.inputs.get(path)])))}.`);
  console.log(`Shared package inputs: ${shared.join(", ") || "none"}`);

  if (missingTargets.length) {
    console.log("PACKED INTEGRATION: FAIL — declared export targets are absent from the fresh packed artifact.");
    process.exitCode = 1;
  } else if (!granular || shared.length) {
    console.log("PACKED INTEGRATION: PARTIAL — package output attribution does not establish optional-module isolation.");
  } else {
    console.log("PACKED INTEGRATION: PASS — package graphs resolve and attribution shows minimal/integrated separation.");
  }
} finally {
  await rm(scratch, { recursive: true, force: true });
}
