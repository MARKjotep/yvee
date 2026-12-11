import { parseNpmPack } from "./npm-pack-json";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type PackRecord = { filename: string };

type BuildResult = {
  label: string;
  scratch: string;
  build: string;
  packageVersion: string;
  sha256: string;
};

const root = resolve(import.meta.dir, "..");
const sourceInputs = [
  "package.json",
  "bun.lock",
  "builder.ts",
  "builder-phases.ts",
  "tsconfig.json",
  "tsconfig.build.json",
  "src",
  "README.md",
  "LICENSE",
  ".npmignore",
  "tools/yvee-cli",
] as const;
const scratchDirs: string[] = [];

function run(command: string, args: string[], cwd: string, forwardStdout = true): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (forwardStdout && result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  }
  return result.stdout;
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function buildAndPack(label: string, sourceSnapshot: string): Promise<BuildResult> {
  const scratch = await mkdtemp(join(tmpdir(), `yvee-reproducible-${label}-`));
  scratchDirs.push(scratch);
  const build = join(scratch, "build");
  const pack = join(scratch, "pack");
  const cache = join(scratch, "npm-cache");
  await Promise.all([mkdir(build), mkdir(pack), mkdir(cache)]);

  // Both builds receive the exact same allowlisted source snapshot. Dependencies
  // are the already-installed workspace tree, whose versions are pinned by
  // bun.lock; no install or network access is needed.
  for (const input of sourceInputs) {
    await cp(join(sourceSnapshot, input), join(build, input), { recursive: true });
  }
  await symlink(join(root, "node_modules"), join(build, "node_modules"), "dir");

  run("bun", ["run", "build"], build);
  const packed = parseNpmPack(run("npm", [
    "pack",
    "--offline",
    "--ignore-scripts",
    "--json",
    "--pack-destination",
    pack,
    "--cache",
    cache,
  ], build, false)) as PackRecord[];
  const filename = packed[0]?.filename;
  if (!filename) throw new Error(`${label}: npm pack did not report a tarball filename`);
  const tarball = join(pack, filename);
  const packageJson = JSON.parse(await readFile(join(build, "package.json"), "utf8")) as { version?: string };
  if (!packageJson.version) throw new Error(`${label}: package.json has no version`);

  return {
    label,
    scratch,
    build,
    packageVersion: packageJson.version,
    sha256: sha256(await readFile(tarball)),
  };
}

try {
  const bunVersion = run("bun", ["--version"], root, false).trim();
  const npmVersion = run("npm", ["--version"], root, false).trim();
  const sourceSnapshot = await mkdtemp(join(tmpdir(), "yvee-reproducible-source-"));
  scratchDirs.push(sourceSnapshot);
  for (const input of sourceInputs) {
    await cp(join(root, input), join(sourceSnapshot, input), { recursive: true });
  }
  const lockDigest = sha256(await readFile(join(sourceSnapshot, "bun.lock")));
  const results: BuildResult[] = [];

  for (const label of ["first", "second"]) {
    const result = await buildAndPack(label, sourceSnapshot);
    results.push(result);
  }

  const [first, second] = results as [BuildResult, BuildResult];
  if (first.packageVersion !== second.packageVersion) {
    throw new Error(`Package versions differ: ${first.packageVersion} vs ${second.packageVersion}`);
  }

  console.log(`Package version: ${first.packageVersion}`);
  console.log(`Toolchain: Bun ${bunVersion}; npm ${npmVersion}; bun.lock SHA-256 ${lockDigest}`);
  console.log(`${first.label} tarball SHA-256: ${first.sha256}`);
  console.log(`${second.label} tarball SHA-256: ${second.sha256}`);
  if (first.sha256 !== second.sha256) {
    throw new Error(`Reproducible package check failed: tarball SHA-256 mismatch (${first.sha256} != ${second.sha256})`);
  }
  console.log("Reproducible package check passed: independently built npm tarballs are byte-identical.");
} finally {
  await Promise.all(scratchDirs.map(path => rm(path, { recursive: true, force: true })));
}
