import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { accountNavigation, type OutputNode } from "../../scripts/production-route-cost";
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
  it("charges static cycles and shared grandchildren once, following only selected lazy edges", () => {
    const file = { size: { raw: 30, gzip: 20, brotli: 10 } };
    const node = (source: string, direct: string[] = [], lazy: string[] = []): OutputNode => ({
      ...file, sources: [source],
      imports: [
        ...direct.map(url => ({ url, dynamic: false })),
        ...lazy.map(url => ({ url, dynamic: true })),
      ],
    });
    const graph = new Map([
      ["/entry", node("entry", ["/runtime"])],
      ["/runtime", node("runtime", ["/entry"], ["/a", "/b", "/unused"])],
      ["/a", node("a", ["/intermediate", "/runtime"], ["/child", "/unused"])],
      ["/b", node("b", ["/shared"], ["/child"])],
      ["/intermediate", node("intermediate", ["/shared"])],
      ["/shared", node("shared", ["/intermediate"])],
      ["/child", node("child", ["/shared"], ["/unused"])],
      ["/unused", node("unused")],
    ]);
    const styles = new Map([["/base.css", file], ["/page.css", file]]);
    const path = (route: string, ...selectedSources: string[]) => ({
      route, selectedSources, declaredCss: ["/base.css", "/page.css", "/page.css"],
    });
    const report = accountNavigation(graph, "/entry", styles, ["/base.css"],
      [path("/a", "a"), path("/a/child", "a", "child"), path("/b/child", "b", "child")],
      ["/a", "/a/child", "/b/child", "/a"]);
    const [a, child, b, back] = report.journey;
    expect(report.bootstrap.js.urls).toEqual(["/entry", "/runtime"]);
    expect(a!.incremental.js.urls).toEqual(["/a", "/intermediate", "/shared"]);
    expect(a!.incremental.js.size).toEqual({ raw: 90, gzip: 60, brotli: 30 });
    expect(a!.incremental.declaredCss.urls).toEqual(["/page.css"]);
    expect(child!.incremental.js.urls).toEqual(["/child"]);
    expect(child!.selectedEdges).toContainEqual({ from: "/a", to: "/child" });
    expect(b!.incremental.js.urls).toEqual(["/b"]);
    expect(b!.selectedEdges).toContainEqual({ from: "/b", to: "/child" });
    expect(report.coldRoutes[2]!.incremental.js.urls).toEqual(["/b", "/child", "/intermediate", "/shared"]);
    expect(back!.cumulative.js.urls).not.toContain("/unused");
    expect(back!.cumulative.js.size).toEqual({ raw: 210, gzip: 140, brotli: 70 });
    for (const category of [back!.incremental.js, back!.incremental.declaredCss]) {
      expect(category).toEqual({ urls: [], size: { raw: 0, gzip: 0, brotli: 0 } });
    }
    expect(() => accountNavigation(graph, "/entry", styles, [], [path("/invalid", "child")], []))
      .toThrow("expected one reachable dynamic target");
    expect(() => accountNavigation(graph, "/entry", styles, ["/missing.css"], [], []))
      .toThrow("Unknown emitted or declared URL");
  });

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
      const scripts = resolve(import.meta.dir, "../../scripts");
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
        for (const file of ["measure-production-app-graph.ts", "production-route-cost.ts"]) {
          await cp(join(scripts, file), join(root, "scripts", file));
        }
        await writeFile(join(root, "src/index.ts"), "export const framework = true;\n");
        for (const file of fixtureFiles) {
          const path = join(root, fixturePath, file);
          await mkdir(dirname(path), { recursive: true });
          const contents = file === "index.tsx"
            ? `${Object.keys(routeViews).map((route) => `void import(${JSON.stringify(`./${route}`)});`).join("\n")}\n`
            : file in routeViews
              ? `export const load = () => import(${JSON.stringify(`../${routeViews[file]}`)});\n`
              : file === "views/dashboard/shell.tsx"
                ? ["overview", "settings", "analytics/chrome", "analytics/overview", "analytics/retention"]
                  .map((view, index) => `export const load${index} = () => import("./${view}.tsx");`).join("\n")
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

      expect(reference.navigation).toBeDefined();
      const { coldRoutes, journey } = reference.navigation!;
      const dash = coldRoutes.filter(step => step.route.startsWith("/dashboard"));
      expect(dash.map(step => step.route)).toEqual([
        "/dashboard", "/dashboard?tab=settings", "/dashboard?tab=analytics%2Foverview", "/dashboard?tab=analytics%2Fretention",
      ]);
      expect(dash[0]!.selectedEdges).toHaveLength(3); // lazy route, shell, overview
      expect(dash[0]!.incremental.js.urls.some(url => url.includes("settings"))).toBe(false);
      expect(dash[1]!.incremental.js.urls.some(url => url.includes("overview"))).toBe(false);
      expect(dash[2]!.incremental.js.urls.some(url => url.includes("retention"))).toBe(false);
      expect(dash[3]!.incremental.js.urls.some(url => url.includes("retention"))).toBe(true);
      expect(dash[0]!.cumulative.declaredCss.urls).toEqual(["/styles/dashboard.css", "/styles/shared.css"]);
      expect(journey.at(-1)!.incremental.js.size.gzip).toBe(0);
      expect(journey.at(-1)!.incremental.declaredCss.size.brotli).toBe(0);
      expect(reference.methodology.navigation).toContain("not observed GETs");
      const invalid = structuredClone(reference);
      invalid.navigation!.journey.at(-1)!.incremental.js.size.gzip = 1;
      expect(() => validateGraphReport(invalid, "Fixture")).toThrow("navigation byte counts are invalid");
      const duplicate = structuredClone(reference);
      duplicate.navigation!.bootstrap.js.urls.push(duplicate.navigation!.bootstrap.js.urls[0]!);
      expect(() => validateGraphReport(duplicate, "Fixture")).toThrow("navigation URLs are missing or duplicated");
      const unstable = structuredClone(reference);
      unstable.navigation!.coldRoutes[0]!.cumulative.js.size.gzip++;
      expect(() => assertRepeatable(reference, unstable, "Fixture")).toThrow("not reproducible");

      await writeFile(join(candidateRoot, fixturePath, "routes/home.tsx"),
        "export const fixture = 'changed'; export const load = () => import('../views/home.tsx');\n");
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
