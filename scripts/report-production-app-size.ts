import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { NavigationReport } from "./production-route-cost";

export const REFERENCE_SHA = "75fd56b0589f454e9fb10d1a227c0815fed37fb3";
const MEASUREMENT_SCRIPT = "scripts/measure-production-app-graph.ts";
const HARNESS_FILES = [MEASUREMENT_SCRIPT, "scripts/production-route-cost.ts"];
const root = resolve(import.meta.dir, "..");

type Size = { raw: number; gzip: number; brotli?: number };
type GraphReport = {
  schemaVersion: number;
  generatedBy: string;
  fixture: string;
  fixtureIdentity: string;
  fixturePath: string;
  workloadFiles: string[];
  frameworkSourceIdentity: string;
  methodology: { build: string; bootstrap: string; gzip: string; brotli?: string; navigation?: string };
  bootstrap: { size: { js: Size; css: Size } };
  css: { total: Size };
  routes: Array<{ route: string; size: Size }>;
  navigation?: NavigationReport;
  dependencies: Array<{ name: string; bytesInOutput: number }>;
};

export type GzipSizeSummary = {
  referenceGzip: number;
  candidateGzip: number;
  delta: number;
};

function assertSize(value: unknown, label: string): asserts value is Size {
  if (!value || typeof value !== "object") throw new Error(`${label} evidence is missing`);
  const size = value as Partial<Size>;
  if (!Number.isSafeInteger(size.raw) || size.raw! <= 0 || !Number.isSafeInteger(size.gzip) || size.gzip! <= 0) {
    throw new Error(`${label} raw and gzip byte counts must be positive safe integers`);
  }
  if (size.brotli !== undefined && (!Number.isSafeInteger(size.brotli) || size.brotli <= 0)) {
    throw new Error(`${label} Brotli byte count must be a positive safe integer`);
  }
}

function validateNavigation(navigation: NavigationReport, label: string) {
  function checkCosts(costs: NavigationReport["bootstrap"]) {
    for (const group of [costs?.js, costs?.declaredCss]) {
      if (!Array.isArray(group?.urls) || group.urls.some(url => typeof url !== "string" || !url.startsWith("/")) ||
          new Set(group.urls).size !== group.urls.length) throw new Error(`${label} navigation URLs are missing or duplicated`);
      for (const bytes of [group.size?.raw, group.size?.gzip, group.size?.brotli]) {
        if (!Number.isSafeInteger(bytes) || (group.urls.length ? bytes <= 0 : bytes !== 0)) {
          throw new Error(`${label} navigation byte counts are invalid`);
        }
      }
    }
  }
  checkCosts(navigation?.bootstrap);
  for (const steps of [navigation.coldRoutes, navigation.journey]) {
    if (!Array.isArray(steps) || !steps.length) throw new Error(`${label} navigation steps are missing`);
    for (const step of steps) {
      if (typeof step?.route !== "string" || !step.route.startsWith("/") ||
          !Array.isArray(step.selectedSources) || !step.selectedSources.length || !Array.isArray(step.selectedEdges)) {
        throw new Error(`${label} navigation selection is missing`);
      }
      checkCosts(step.incremental);
      checkCosts(step.cumulative);
    }
  }
}

export function validateGraphReport(value: unknown, label: string): asserts value is GraphReport {
  if (!value || typeof value !== "object") throw new Error(`${label} report evidence is missing or invalid`);
  const report = value as Partial<GraphReport>;
  if (report.schemaVersion !== 1) throw new Error(`${label} report has unsupported or missing schemaVersion`);
  if (typeof report.generatedBy !== "string" || !/^Bun \d/.test(report.generatedBy)) {
    throw new Error(`${label} report is missing a valid Bun toolchain identity`);
  }
  if (typeof report.fixture !== "string" || typeof report.fixtureIdentity !== "string" ||
      !/^sha256:[a-f0-9]{64}$/.test(report.fixtureIdentity)) {
    throw new Error(`${label} report is missing a content-derived workload identity`);
  }
  if (typeof report.fixturePath !== "string" || !report.fixturePath || report.fixturePath.startsWith("/") ||
      report.fixturePath.split(/[\\/]/).includes("..")) {
    throw new Error(`${label} report is missing a valid repository-relative fixture path`);
  }
  if (!Array.isArray(report.workloadFiles) || report.workloadFiles.length === 0 ||
      report.workloadFiles.some((path) => typeof path !== "string" || path.startsWith("/") || path.split(/[\\/]/).includes("..")) ||
      typeof report.frameworkSourceIdentity !== "string" || !/^sha256:[a-f0-9]{64}$/.test(report.frameworkSourceIdentity)) {
    throw new Error(`${label} report is missing workload files or framework source snapshot identity`);
  }
  if (!report.methodology || typeof report.methodology.build !== "string" ||
      typeof report.methodology.bootstrap !== "string" || typeof report.methodology.gzip !== "string") {
    throw new Error(`${label} report is missing comparable build/compression methodology evidence`);
  }
  assertSize(report.bootstrap?.size?.js, `${label} bootstrap JS`);
  assertSize(report.bootstrap?.size?.css, `${label} bootstrap CSS`);
  assertSize(report.css?.total, `${label} total CSS`);
  if (!Array.isArray(report.routes) || report.routes.length === 0) throw new Error(`${label} route size evidence is missing`);
  for (const route of report.routes) {
    if (typeof route.route !== "string" || !route.route.startsWith("/")) throw new Error(`${label} route identity is invalid`);
    assertSize(route.size, `${label} route ${route.route}`);
  }
  // Accept older v1 archives for historical review. Live runs below require navigation.
  if (report.navigation !== undefined) validateNavigation(report.navigation, label);
  if (!Array.isArray(report.dependencies) || report.dependencies.length !== 0) {
    throw new Error(`${label} demo graph must bundle no external packages`);
  }
}

export function assertFixturePath(report: GraphReport, expectedPath: string, label: string) {
  const normalizedExpected = expectedPath.replaceAll("\\", "/");
  const normalizedActual = report.fixturePath.replaceAll("\\", "/");
  if (normalizedActual !== normalizedExpected || !report.fixture.startsWith(`${normalizedExpected}/index.tsx`)) {
    throw new Error(`${label} measured unexpected fixture path ${report.fixturePath}; expected ${expectedPath}`);
  }
}

function comparableIdentity(report: GraphReport) {
  const selections = (steps: NavigationReport["journey"]) =>
    steps.map(({ route, selectedSources }) => ({ route, selectedSources }));
  return JSON.stringify({
    schemaVersion: report.schemaVersion,
    generatedBy: report.generatedBy,
    fixtureIdentity: report.fixtureIdentity,
    workloadFiles: report.workloadFiles,
    methodology: report.methodology,
    routes: report.routes.map(({ route }) => route),
    coldRoutes: report.navigation && selections(report.navigation.coldRoutes),
    journey: report.navigation && selections(report.navigation.journey),
  });
}

function measurements(report: GraphReport) {
  return JSON.stringify({
    bootstrapJs: report.bootstrap.size.js,
    bootstrapCss: report.bootstrap.size.css,
    css: report.css.total,
    routes: report.routes.map(({ route, size }) => ({ route, size })),
    navigation: report.navigation,
  });
}

export function assertComparable(reference: GraphReport, candidate: GraphReport) {
  if (comparableIdentity(reference) !== comparableIdentity(candidate)) {
    throw new Error("Reference and candidate graph evidence is incompatible (toolchain, fixture, methodology, or routes differ)");
  }
}

export function assertRepeatable(first: GraphReport, second: GraphReport, label: string) {
  validateGraphReport(first, `${label} run 1`);
  validateGraphReport(second, `${label} run 2`);
  assertComparable(first, second);
  if (first.frameworkSourceIdentity !== second.frameworkSourceIdentity) {
    throw new Error(`${label} framework source changed between repeated measurements`);
  }
  if (measurements(first) !== measurements(second)) {
    throw new Error(`${label} measurements are not reproducible: repeated byte counts differ`);
  }
}

export function summarizeGzipSize(referenceGzip: number, candidateGzip: number): GzipSizeSummary {
  if (!Number.isSafeInteger(referenceGzip) || referenceGzip <= 0 ||
      !Number.isSafeInteger(candidateGzip) || candidateGzip <= 0) {
    throw new Error("Reference and candidate gzip measurements must be positive safe integers");
  }
  return {
    referenceGzip,
    candidateGzip,
    delta: candidateGzip - referenceGzip,
  };
}

function run(command: string, args: string[], cwd: string, input?: Uint8Array) {
  const result = spawnSync(command, args, { cwd, input, encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
  if (result.error) throw new Error(`Unable to run ${command}: ${result.error.message}`);
  if (result.status !== 0) {
    const details = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}${details ? `:\n${details}` : ""}`);
  }
  return result.stdout;
}

function measure(repoRoot: string, fixturePath: string, label: string): GraphReport {
  const output = run(process.execPath, ["run", MEASUREMENT_SCRIPT, fixturePath], repoRoot);
  let report: unknown;
  try {
    report = JSON.parse(output);
  } catch {
    throw new Error(`${label} graph script did not produce valid JSON evidence`);
  }
  validateGraphReport(report, label);
  assertFixturePath(report, fixturePath, label);
  if (!report.navigation) {
    throw new Error(`${label} is missing selected navigation evidence`);
  }
  return report;
}

async function pointPackageExportsAtSource(repoRoot: string) {
  const path = join(repoRoot, "package.json");
  const metadata = JSON.parse(await readFile(path, "utf8"));
  metadata.main = "./src/index.ts";
  metadata.exports = {
    ".": { types: "./src/index.ts", default: "./src/index.ts" },
    "./browser": { types: "./src/browser.ts", default: "./src/browser.ts" },
    "./server": { types: "./src/server.ts", default: "./src/server.ts" },
    "./jsx-runtime": { types: "./src/jsx-runtime.ts", default: "./src/jsx-runtime.ts" },
    "./jsx-dev-runtime": { types: "./src/jsx-runtime.ts", default: "./src/jsx-runtime.ts" },
  };
  await writeFile(path, `${JSON.stringify(metadata, null, 2)}\n`);
}

function printNavigation(label: string, navigation: NavigationReport) {
  const row = (name: string, summary: NavigationReport["bootstrap"]) => {
    const { js, declaredCss } = summary;
    const counts = ({ raw, gzip, brotli }: Size) => `${raw}/${gzip}/${brotli}`;
    console.log(`${label} ${name}: JS=${counts(js.size)} (${js.urls.length} files), declared CSS=${counts(declaredCss.size)} (${declaredCss.urls.length} files)`);
  };
  row("static entry", navigation.bootstrap);
  for (const step of navigation.coldRoutes) row(`cold ${step.route}`, step.cumulative);
  for (const [index, step] of navigation.journey.entries()) row(`journey ${index + 1} incremental ${step.route}`, step.incremental);
  row("journey union", navigation.journey.at(-1)!.cumulative);
}

function printSize(label: string, size: Size) {
  const brotli = size.brotli === undefined ? "" : `, brotli=${size.brotli} bytes`;
  console.log(`${label}: raw=${size.raw} bytes, gzip=${size.gzip} bytes${brotli}`);
}

async function main() {
  const scratch = await mkdtemp(join(tmpdir(), "yvee-performance-budget-"));
  try {
    let archive: Uint8Array;
    try {
      const result = spawnSync("git", ["archive", "--format=tar", REFERENCE_SHA], {
        cwd: root,
        encoding: "buffer",
        maxBuffer: 128 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(result.stderr.toString("utf8"));
      archive = result.stdout;
    } catch (error) {
      throw new Error(`Pinned reference ${REFERENCE_SHA} is unavailable; fetch the required Git history. ${String(error)}`);
    }
    const referenceRoot = join(scratch, "reference");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(referenceRoot, { recursive: true });
    run("tar", ["-xf", "-", "-C", referenceRoot], scratch, archive);
    await pointPackageExportsAtSource(referenceRoot);
    await cp(join(root, "tsconfig.json"), join(referenceRoot, "tsconfig.json"));

    const candidateRoot = join(scratch, "candidate");
    await mkdir(candidateRoot, { recursive: true });
    await cp(join(root, "src"), join(candidateRoot, "src"), { recursive: true });
    await cp(join(referenceRoot, "test/yvee-bun"), join(candidateRoot, "test/yvee-bun"), { recursive: true });
    // Read each current harness file once. Never compare an old graph algorithm
    // with a new one or accidentally resolve helpers from the working tree.
    for (const snapshot of [referenceRoot, candidateRoot]) await mkdir(join(snapshot, "scripts"), { recursive: true });
    for (const file of HARNESS_FILES) {
      const source = await readFile(join(root, file));
      for (const snapshot of [referenceRoot, candidateRoot]) {
        const target = join(snapshot, file);
        await writeFile(target, source);
        if (!(await readFile(target)).equals(source)) throw new Error(`Unable to stage shared graph harness: ${file}`);
      }
    }
    await cp(join(root, "package.json"), join(candidateRoot, "package.json"));
    await pointPackageExportsAtSource(candidateRoot);
    await cp(join(root, "tsconfig.json"), join(candidateRoot, "tsconfig.json"));

    const referenceRuns = [measure(referenceRoot, "test/yvee-bun", "reference"), measure(referenceRoot, "test/yvee-bun", "reference")];
    const candidateRuns = [measure(candidateRoot, "test/yvee-bun", "candidate"), measure(candidateRoot, "test/yvee-bun", "candidate")];
    assertRepeatable(referenceRuns[0]!, referenceRuns[1]!, "Reference");
    assertRepeatable(candidateRuns[0]!, candidateRuns[1]!, "Candidate");
    const reference = referenceRuns[0]!;
    const candidate = candidateRuns[0]!;
    assertComparable(reference, candidate);

    const size = summarizeGzipSize(reference.bootstrap.size.js.gzip, candidate.bootstrap.size.js.gzip);
    console.log(`Reference SHA: ${REFERENCE_SHA}`);
    console.log(`Toolchain / workload identity: ${candidate.generatedBy}; ${candidate.fixtureIdentity}`);
    console.log(`Workload files: ${candidate.workloadFiles.length} authored files; identical in both snapshots`);
    console.log(`Reference framework source identity: ${reference.frameworkSourceIdentity}`);
    console.log(`Candidate framework source identity: ${candidate.frameworkSourceIdentity}`);
    console.log(`Reference fixture: ${reference.fixture}`);
    console.log(`Candidate fixture: ${candidate.fixture}`);
    console.log(`Reference fixture path: ${reference.fixturePath} (${referenceRoot})`);
    console.log(`Candidate fixture path: ${candidate.fixturePath} (${join(candidateRoot, candidate.fixturePath)})`);
    console.log("Legacy inventory: gzip 9 and Brotli 9 over concatenated categories. Route rows are not page loads.");
    printSize("Reference bootstrap JS (two equal runs)", reference.bootstrap.size.js);
    printSize("Candidate bootstrap JS (two equal runs)", candidate.bootstrap.size.js);
    console.log(`Gzip delta: ${size.delta >= 0 ? "+" : ""}${size.delta} bytes`);
    printSize("Reference bootstrap CSS", reference.bootstrap.size.css);
    printSize("Candidate bootstrap CSS", candidate.bootstrap.size.css);
    printSize("Reference total CSS", reference.css.total);
    printSize("Candidate total CSS", candidate.css.total);
    for (let index = 0; index < reference.routes.length; index++) {
      const before = reference.routes[index]!;
      const after = candidate.routes[index]!;
      printSize(`Reference route ${before.route}`, before.size);
      printSize(`Candidate route ${after.route}`, after.size);
    }
    console.log("Source model, not observed GETs. Per-file raw/gzip 9/Brotli 9 bytes. Cold includes entry; journey starts after entry.");
    printNavigation("Reference", reference.navigation!);
    printNavigation("Candidate", candidate.navigation!);
    console.log("Production bootstrap size comparison complete; no byte cap is enforced.");
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
