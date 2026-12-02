import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

type Metrics = { linesFound: number; linesHit: number; functionsFound: number; functionsHit: number };
type RecordMetrics = Metrics & { source: string; lineRows: Map<number, number>; functionRows: Map<string, number> };

const root = resolve(import.meta.dir, "..");
const subsystems = [
  { name: "DOM and rendering", matches: (p: string) => p.startsWith("src/dom/") },
  {
    name: "Yvee routing",
    matches: (p: string) => p.startsWith("src/yvee/routing/") || [
      "src/yvee/client/load-page.ts", "src/yvee/client/navigation.ts",
      "src/yvee/client/regions.ts", "src/yvee/client/runtime/history.ts",
    ].includes(p),
  },
  {
    name: "Network",
    matches: (p: string) => [
      "src/yvee/platform/request.ts", "src/yvee/platform/streams.ts",
      "src/yvee/platform/websocket.ts",
    ].includes(p),
  },
  {
    name: "Storage and platform",
    matches: (p: string) => p.startsWith("src/core/storage/") || p.startsWith("src/core/indexeddb/") || [
      "src/yvee/platform/storage.ts", "src/yvee/platform/cookie.ts", "src/yvee/platform/env.ts",
    ].includes(p),
  },
  {
    name: "Core state and ownership",
    matches: (p: string) => p.startsWith("src/core/"),
  },
  {
    name: "Yvee app, runtime, and SSR",
    matches: (p: string) => p.startsWith("src/yvee/"),
  },
  { name: "Utility element API", matches: (p: string) => p.startsWith("src/$/") },
  { name: "Package and platform entries", matches: (p: string) => p.startsWith("src/") },
];

function emptyMetrics(): Metrics {
  return { linesFound: 0, linesHit: 0, functionsFound: 0, functionsHit: 0 };
}

function parseInteger(raw: string): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

function parseLcov(text: string): { records: RecordMetrics[]; malformed: number } {
  const records: RecordMetrics[] = [];
  let current: RecordMetrics | undefined;
  let malformed = 0;
  const finish = () => {
    if (current?.source) records.push(current);
    current = undefined;
  };

  for (const raw of text.split(/\r?\n/)) {
    if (!raw) continue;
    if (raw === "end_of_record") { finish(); continue; }
    if (raw.startsWith("TN:")) continue;
    if (raw.startsWith("SF:")) {
      finish();
      const source = raw.slice(3);
      if (!source) { malformed++; continue; }
      current = { source, ...emptyMetrics(), lineRows: new Map(), functionRows: new Map() };
      continue;
    }
    if (!current) { malformed++; continue; }

    if (raw.startsWith("DA:")) {
      const match = /^DA:(\d+),(\d+)(?:,\d+)?$/.exec(raw);
      const line = match && parseInteger(match[1]);
      const hits = match && parseInteger(match[2]);
      if (line === undefined || hits === undefined) { malformed++; continue; }
      current.lineRows.set(line, hits);
    } else if (raw.startsWith("FN:")) {
      const comma = raw.indexOf(",", 3);
      const line = comma < 0 ? undefined : parseInteger(raw.slice(3, comma));
      const name = comma < 0 ? "" : raw.slice(comma + 1);
      if (line === undefined || !name) { malformed++; continue; }
      if (!current.functionRows.has(name)) current.functionRows.set(name, 0);
    } else if (raw.startsWith("FNDA:")) {
      const comma = raw.indexOf(",", 5);
      const hits = comma < 0 ? undefined : parseInteger(raw.slice(5, comma));
      const name = comma < 0 ? "" : raw.slice(comma + 1);
      if (hits === undefined || !name) { malformed++; continue; }
      current.functionRows.set(name, hits);
    } else if (/^(LF|LH|FNF|FNH):/.test(raw)) {
      const value = parseInteger(raw.slice(raw.indexOf(":") + 1));
      if (value === undefined) { malformed++; continue; }
      const key = raw.slice(0, raw.indexOf(":"));
      if (key === "LF") current.linesFound = value;
      else if (key === "LH") current.linesHit = value;
      else if (key === "FNF") current.functionsFound = value;
      else current.functionsHit = value;
    }
  }
  finish();

  for (const record of records) {
    if (record.linesFound === 0 && record.lineRows.size) {
      record.linesFound = record.lineRows.size;
      record.linesHit = [...record.lineRows.values()].filter((hits) => hits > 0).length;
    }
    if (record.functionsFound === 0 && record.functionRows.size) {
      record.functionsFound = record.functionRows.size;
      record.functionsHit = [...record.functionRows.values()].filter((hits) => hits > 0).length;
    }
    record.linesHit = Math.min(record.linesHit, record.linesFound);
    record.functionsHit = Math.min(record.functionsHit, record.functionsFound);
  }
  return { records, malformed };
}

function sourcePath(raw: string): string | undefined {
  const candidate = resolve(root, raw);
  const rel = relative(root, candidate).split(sep).join("/");
  if (rel === ".." || rel.startsWith("../") || isAbsolute(rel) || !rel.startsWith("src/")) return undefined;
  if (!/\.tsx?$/.test(rel)) return undefined;
  return rel;
}

function percent(hit: number, found: number): string {
  return found === 0 ? "n/a" : `${(100 * hit / found).toFixed(1)}%`;
}

const tempDir = mkdtempSync(join(tmpdir(), "yvee-subsystem-coverage-"));
let testExit = 1;
try {
  console.log(`Coverage command: bun test --coverage --coverage-reporter=lcov --coverage-dir ${tempDir}`);
  console.log(`Environment: Bun ${Bun.version}; LCOV output is temporary and will be removed after reporting.`);
  const result = spawnSync(process.execPath, [
    "test", "--coverage", "--coverage-reporter=lcov", `--coverage-dir=${tempDir}`,
  ], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  testExit = result.status ?? 1;
  if (result.error) throw result.error;

  const lcovPath = join(tempDir, "lcov.info");
  let lcov: string;
  try { lcov = readFileSync(lcovPath, "utf8"); }
  catch { throw new Error(`Bun did not produce expected LCOV file: ${lcovPath}`); }

  const parsed = parseLcov(lcov);
  const totals = new Map(subsystems.map(({ name }) => [name, emptyMetrics()]));
  let sourceFiles = 0;
  for (const record of parsed.records) {
    const path = sourcePath(record.source);
    if (!path) continue;
    const group = subsystems.find((subsystem) => subsystem.matches(path));
    if (!group) continue;
    const target = totals.get(group.name)!;
    target.linesFound += record.linesFound;
    target.linesHit += record.linesHit;
    target.functionsFound += record.functionsFound;
    target.functionsHit += record.functionsHit;
    sourceFiles++;
  }

  console.log("\nSource-only LCOV coverage by subsystem (counts and percentages; no overall score or gate):");
  console.log("Subsystem | Source files | Lines hit/found | Line % | Functions hit/found | Function %");
  console.log("---|---:|---:|---:|---:|---:");
  for (const { name } of subsystems) {
    const m = totals.get(name)!;
    const files = parsed.records.filter((record) => {
      const path = sourcePath(record.source);
      return path !== undefined && subsystems.find((s) => s.matches(path))?.name === name;
    }).length;
    console.log(`${name} | ${files} | ${m.linesHit}/${m.linesFound} | ${percent(m.linesHit, m.linesFound)} | ${m.functionsHit}/${m.functionsFound} | ${percent(m.functionsHit, m.functionsFound)}`);
  }
  console.log(`\nParsed ${sourceFiles} source records from ${parsed.records.length} LCOV records.${parsed.malformed ? ` Ignored ${parsed.malformed} malformed or out-of-record rows.` : " No malformed LCOV rows."}`);
  if (sourceFiles === 0) throw new Error("LCOV contained no recognized source-module records.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

if (testExit !== 0) process.exitCode = testExit;
