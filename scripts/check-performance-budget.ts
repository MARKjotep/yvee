import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const REFERENCE_SHA = "75fd56b0589f454e9fb10d1a227c0815fed37fb3";
const MEASUREMENT_SCRIPT = "scripts/measure-production-app-graph.ts";
const root = resolve(import.meta.dir, "..");

type Size = { raw: number; gzip: number };
type GraphReport = {
  schemaVersion: number;
  generatedBy: string;
  fixture: string;
  methodology: { build: string; bootstrap: string; gzip: string };
  bootstrap: { size: { js: Size; css: Size } };
  css: { total: Size };
  routes: Array<{ route: string; size: Size }>;
  dependencies: Array<{ name: string; bytesInOutput: number }>;
};

export type BudgetResult = {
  referenceGzip: number;
  candidateGzip: number;
  delta: number;
  maxAllowed: bigint;
  passed: boolean;
};

function assertSize(value: unknown, label: string): asserts value is Size {
  if (!value || typeof value !== "object") throw new Error(`${label} evidence is missing`);
  const size = value as Partial<Size>;
  if (!Number.isSafeInteger(size.raw) || size.raw! <= 0 || !Number.isSafeInteger(size.gzip) || size.gzip! <= 0) {
    throw new Error(`${label} raw and gzip byte counts must be positive safe integers`);
  }
}

export function validateGraphReport(value: unknown, label: string): asserts value is GraphReport {
  if (!value || typeof value !== "object") throw new Error(`${label} report evidence is missing or invalid`);
  const report = value as Partial<GraphReport>;
  if (report.schemaVersion !== 1) throw new Error(`${label} report has unsupported or missing schemaVersion`);
  if (typeof report.generatedBy !== "string" || !/^Bun \d/.test(report.generatedBy)) {
    throw new Error(`${label} report is missing a valid Bun toolchain identity`);
  }
  if (typeof report.fixture !== "string" || !report.fixture.includes("test/yvee-bun/index.tsx")) {
    throw new Error(`${label} report is missing the expected production demo fixture identity`);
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
  if (!Array.isArray(report.dependencies) || report.dependencies.length !== 0) {
    throw new Error(`${label} demo graph must bundle no external packages`);
  }
}

function comparableIdentity(report: GraphReport) {
  return JSON.stringify({
    schemaVersion: report.schemaVersion,
    generatedBy: report.generatedBy,
    fixture: report.fixture,
    methodology: report.methodology,
    routes: report.routes.map(({ route }) => route),
  });
}

function measurements(report: GraphReport) {
  return JSON.stringify({
    bootstrapJs: report.bootstrap.size.js,
    bootstrapCss: report.bootstrap.size.css,
    css: report.css.total,
    routes: report.routes.map(({ route, size }) => ({ route, size })),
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
  if (measurements(first) !== measurements(second)) {
    throw new Error(`${label} measurements are not reproducible: repeated byte counts differ`);
  }
}

export function evaluateBudget(referenceGzip: number, candidateGzip: number): BudgetResult {
  if (!Number.isSafeInteger(referenceGzip) || referenceGzip <= 0 ||
      !Number.isSafeInteger(candidateGzip) || candidateGzip <= 0) {
    throw new Error("Reference and candidate gzip measurements must be positive safe integers");
  }
  const maxAllowed = BigInt(referenceGzip) * 110n / 100n;
  return {
    referenceGzip,
    candidateGzip,
    delta: candidateGzip - referenceGzip,
    maxAllowed,
    passed: BigInt(candidateGzip) <= maxAllowed,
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

function measure(repoRoot: string, label: string): GraphReport {
  const output = run(process.execPath, ["run", MEASUREMENT_SCRIPT], repoRoot);
  let report: unknown;
  try {
    report = JSON.parse(output);
  } catch {
    throw new Error(`${label} graph script did not produce valid JSON evidence`);
  }
  validateGraphReport(report, label);
  return report;
}

function printSize(label: string, size: Size) {
  console.log(`${label}: raw=${size.raw} bytes, gzip=${size.gzip} bytes`);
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

    const referenceHarness = await readFile(join(referenceRoot, MEASUREMENT_SCRIPT));
    const candidateHarness = await readFile(join(root, MEASUREMENT_SCRIPT));
    if (!referenceHarness.equals(candidateHarness)) {
      throw new Error(`Production graph harness differs from pinned reference ${REFERENCE_SHA}; establish a comparable reference before measuring`);
    }

    const referenceRuns = [measure(referenceRoot, "reference"), measure(referenceRoot, "reference")];
    const candidateRuns = [measure(root, "candidate"), measure(root, "candidate")];
    assertRepeatable(referenceRuns[0]!, referenceRuns[1]!, "Reference");
    assertRepeatable(candidateRuns[0]!, candidateRuns[1]!, "Candidate");
    const reference = referenceRuns[0]!;
    const candidate = candidateRuns[0]!;
    assertComparable(reference, candidate);

    const result = evaluateBudget(reference.bootstrap.size.js.gzip, candidate.bootstrap.size.js.gzip);
    console.log(`Reference SHA: ${REFERENCE_SHA}`);
    console.log(`Toolchain / fixture: ${candidate.generatedBy}; ${candidate.fixture}`);
    printSize("Reference bootstrap JS (two equal runs)", reference.bootstrap.size.js);
    printSize("Candidate bootstrap JS (two equal runs)", candidate.bootstrap.size.js);
    console.log(`Gzip delta: ${result.delta >= 0 ? "+" : ""}${result.delta} bytes`);
    console.log(`Threshold: +10%; maximum allowed candidate gzip=${result.maxAllowed} bytes`);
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
    if (!result.passed) throw new Error(`Performance budget failed: candidate gzip ${result.candidateGzip} exceeds ${result.maxAllowed} bytes`);
    console.log("Performance size budget passed.");
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (import.meta.main) await main();
