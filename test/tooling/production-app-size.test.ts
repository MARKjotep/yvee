import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  assertComparable,
  assertFixturePath,
  assertRepeatable,
  summarizeGzipSize,
  validateGraphReport,
} from "../../scripts/report-production-app-size";

function report(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    generatedBy: "Bun 1.4.5",
    fixture: "examples/yvee-bun/index.tsx (representative Yvee Bun demo)",
    fixtureIdentity: `sha256:${"a".repeat(64)}`,
    fixturePath: "examples/yvee-bun",
    workloadFiles: ["index.tsx", "routes/home.tsx"],
    frameworkSourceIdentity: `sha256:${"b".repeat(64)}`,
    methodology: { build: "fixed browser split build", bootstrap: "entry and static JS graph", gzip: "level 9" },
    bootstrap: { size: { js: { raw: 100, gzip: 100 }, css: { raw: 20, gzip: 15 } } },
    css: { total: { raw: 50, gzip: 30 } },
    routes: [{ route: "/", size: { raw: 40, gzip: 25 } }],
    dependencies: [],
    ...overrides,
  };
}

describe("production app graph size reporting", () => {
  it("reports positive, zero, or negative byte deltas without applying a cap", () => {
    expect(summarizeGzipSize(100, 100)).toEqual({
      referenceGzip: 100,
      candidateGzip: 100,
      delta: 0,
    });
    expect(summarizeGzipSize(100, 125)).toEqual({ referenceGzip: 100, candidateGzip: 125, delta: 25 });
    expect(summarizeGzipSize(100, 75)).toEqual({ referenceGzip: 100, candidateGzip: 75, delta: -25 });
    expect(() => summarizeGzipSize(0, 10)).toThrow("positive safe integers");
    expect(() => summarizeGzipSize(10, Number.MAX_SAFE_INTEGER + 1)).toThrow("positive safe integers");
  });

  it("rejects missing, invalid, or incompatible graph evidence", () => {
    expect(() => validateGraphReport(undefined, "candidate")).toThrow("evidence is missing or invalid");
    expect(() => validateGraphReport({ ...report(), bootstrap: {} }, "candidate")).toThrow("bootstrap JS evidence is missing");
    expect(() => validateGraphReport(report({ css: { total: { raw: 50, gzip: 30, brotli: 0 } } }), "candidate"))
      .toThrow("Brotli byte count must be a positive safe integer");
    expect(() => validateGraphReport({ ...report(), dependencies: [{ name: "pkg", bytesInOutput: 2 }] }, "candidate"))
      .toThrow("must bundle no external packages");
    expect(() => assertComparable(report() as never, report({ generatedBy: "Bun 9.0.0" }) as never))
      .toThrow("evidence is incompatible");
    expect(() => assertComparable(report() as never, report({ fixtureIdentity: `sha256:${"c".repeat(64)}` }) as never))
      .toThrow("evidence is incompatible");
    expect(() => assertComparable(report() as never, report({ workloadFiles: ["index.tsx", "routes/changed.tsx"] }) as never))
      .toThrow("evidence is incompatible");
    expect(() => assertComparable(report() as never, report({
      methodology: { build: "different build", bootstrap: "entry and static JS graph", gzip: "level 9" },
    }) as never)).toThrow("evidence is incompatible");
    expect(() => validateGraphReport(report({ fixturePath: "../other-demo" }), "candidate"))
      .toThrow("repository-relative fixture path");
  });

  it("accepts the same fixture workload at distinct snapshot paths", () => {
    const reference = report({
      fixture: "test/yvee-bun/index.tsx (representative Yvee Bun demo)",
      fixturePath: "test/yvee-bun",
    });
    const candidate = report({ fixturePath: "examples/yvee-bun" });
    expect(() => assertComparable(reference as never, candidate as never)).not.toThrow();
    expect(() => assertFixturePath(reference as never, "test/yvee-bun", "reference")).not.toThrow();
    expect(() => assertFixturePath(candidate as never, "examples/yvee-bun", "candidate")).not.toThrow();
    expect(() => assertFixturePath(reference as never, "examples/yvee-bun", "reference"))
      .toThrow("measured unexpected fixture path");
  });

  it("compares reports from the real graph harness and detects changed workload source", async () => {
    const scratch = await mkdtemp(join(tmpdir(), "yvee-size-identity-test-"));
    try {
      const referenceRoot = join(scratch, "reference");
      const candidateRoot = join(scratch, "candidate");
      const fixturePath = "fixture";
      const measurementScript = resolve(import.meta.dir, "../../scripts/measure-production-app-graph.ts");
      const fixtureFiles = [
        "index.tsx",
        "routes/home.tsx", "routes/features.tsx", "routes/studio.tsx", "routes/metadata.tsx",
        "routes/async-dom.tsx", "routes/dashboard.tsx", "routes/tasks.tsx",
        "views/home.tsx", "views/features.tsx", "views/studio.tsx", "views/metadata.tsx",
        "views/async-dom.tsx", "views/dashboard/shell.tsx", "views/dashboard/overview.tsx",
        "views/dashboard/settings.tsx", "views/dashboard/analytics/chrome.tsx",
        "views/dashboard/analytics/overview.tsx", "views/dashboard/analytics/retention.tsx",
        "views/tasks.tsx",
        "styles/shared.css", "styles/home.css", "styles/studio.css", "styles/metadata.css",
        "styles/dashboard.css", "styles/tasks.css",
      ];
      const routeViews: Record<string, string> = {
        "routes/home.tsx": "views/home.tsx",
        "routes/features.tsx": "views/features.tsx",
        "routes/studio.tsx": "views/studio.tsx",
        "routes/metadata.tsx": "views/metadata.tsx",
        "routes/async-dom.tsx": "views/async-dom.tsx",
        "routes/dashboard.tsx": "views/dashboard/shell.tsx",
        "routes/tasks.tsx": "views/tasks.tsx",
      };
      for (const root of [referenceRoot, candidateRoot]) {
        await mkdir(join(root, "scripts"), { recursive: true });
        await mkdir(join(root, "src"), { recursive: true });
        await mkdir(join(root, fixturePath), { recursive: true });
        await cp(measurementScript, join(root, "scripts/measure-production-app-graph.ts"));
        await writeFile(join(root, "src/index.ts"), "export const framework = true;\n");
        for (const file of fixtureFiles) {
          const path = join(root, fixturePath, file);
          await mkdir(dirname(path), { recursive: true });
          const contents = file === "index.tsx"
            ? `${Object.keys(routeViews).map((route) => `void import(${JSON.stringify(`./${route}`)});`).join("\n")}\n`
            : file in routeViews
              ? `export const load = () => import(${JSON.stringify(`../${routeViews[file]}`)});\n`
              : file.endsWith(".css") ? "body { color: black; }\n" : `export const fixture = ${JSON.stringify(file)};\n`;
          await writeFile(path, contents);
        }
      }
      const measure = async (root: string) => {
        const result = spawnSync(process.execPath, ["run", "scripts/measure-production-app-graph.ts", fixturePath], {
          cwd: root,
          encoding: "utf8",
          maxBuffer: 32 * 1024 * 1024,
        });
        if (result.error) throw result.error;
        if (result.status !== 0) throw new Error(`Graph harness failed: ${result.stderr || result.stdout}`);
        return JSON.parse(result.stdout);
      };
      const reference = await measure(referenceRoot);
      const candidate = await measure(candidateRoot);
      validateGraphReport(reference, "reference");
      validateGraphReport(candidate, "candidate");
      expect(reference.fixtureIdentity).toBe(candidate.fixtureIdentity);
      expect(reference.methodology.brotli).toContain("Quality 9");
      expect(reference.bootstrap.size.js.brotli).toBeGreaterThan(0);
      expect(reference.bootstrap.size.css.brotli).toBeGreaterThan(0);
      expect(reference.routes.find(({ route }: { route: string }) => route === "/features")?.size.brotli).toBeGreaterThan(0);
      expect(() => assertRepeatable(reference as never, candidate as never, "Fixture")).not.toThrow();
      expect(() => assertComparable(reference as never, candidate as never)).not.toThrow();

      await writeFile(join(candidateRoot, join(fixturePath, "routes/home.tsx")), "export const fixture = 'changed';\n");
      const changed = await measure(candidateRoot);
      validateGraphReport(changed, "changed candidate");
      expect(changed.fixtureIdentity).not.toBe(reference.fixtureIdentity);
      expect(changed.workloadFiles).toEqual(reference.workloadFiles);
      expect(changed.routes.map(({ route }: { route: string }) => route))
        .toEqual(reference.routes.map(({ route }: { route: string }) => route));
      expect(() => assertComparable(reference as never, changed as never)).toThrow("evidence is incompatible");
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it("rejects nonreproducible repeated byte measurements", () => {
    const first = report();
    const second = report({ bootstrap: { size: { js: { raw: 101, gzip: 100 }, css: { raw: 20, gzip: 15 } } } });
    expect(() => assertRepeatable(first as never, second as never, "Candidate"))
      .toThrow("measurements are not reproducible");
  });

  it("accepts repeatable measurements with the same graph identity", () => {
    expect(() => assertRepeatable(report() as never, report() as never, "Candidate")).not.toThrow();
    expect(() => assertRepeatable(report() as never, report({ frameworkSourceIdentity: `sha256:${"d".repeat(64)}` }) as never, "Candidate"))
      .toThrow("framework source changed between repeated measurements");
  });
});
