import { describe, expect, it } from "bun:test";
import {
  assertComparable,
  assertRepeatable,
  evaluateBudget,
  validateGraphReport,
} from "../../scripts/check-performance-budget";

function report(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    generatedBy: "Bun 1.4.5",
    fixture: "test/yvee-bun/index.tsx (representative Yvee Bun demo)",
    methodology: { build: "fixed browser split build", bootstrap: "entry and static JS graph", gzip: "level 9" },
    bootstrap: { size: { js: { raw: 100, gzip: 100 }, css: { raw: 20, gzip: 15 } } },
    css: { total: { raw: 50, gzip: 30 } },
    routes: [{ route: "/", size: { raw: 40, gzip: 25 } }],
    dependencies: [],
    ...overrides,
  };
}

describe("production performance size budget", () => {
  it("accepts unchanged, exactly +10%, and integer growth within the 10% ceiling", () => {
    expect(evaluateBudget(100, 100).passed).toBe(true);
    expect(evaluateBudget(100, 110).passed).toBe(true);
    expect(evaluateBudget(11, 12).passed).toBe(true);
  });

  it("rejects growth above +10% and reports the byte boundary", () => {
    expect(evaluateBudget(100, 111)).toEqual({
      referenceGzip: 100,
      candidateGzip: 111,
      delta: 11,
      maxAllowed: 110n,
      passed: false,
    });
    expect(evaluateBudget(11, 13).passed).toBe(false);
  });

  it("calculates the cap without floating point rounding", () => {
    expect(evaluateBudget(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER).maxAllowed)
      .toBe(BigInt(Number.MAX_SAFE_INTEGER) * 110n / 100n);
  });

  it("rejects missing, invalid, or incompatible graph evidence", () => {
    expect(() => validateGraphReport(undefined, "candidate")).toThrow("evidence is missing or invalid");
    expect(() => validateGraphReport({ ...report(), bootstrap: {} }, "candidate")).toThrow("bootstrap JS evidence is missing");
    expect(() => validateGraphReport({ ...report(), dependencies: [{ name: "pkg", bytesInOutput: 2 }] }, "candidate"))
      .toThrow("must bundle no external packages");
    expect(() => assertComparable(report() as never, report({ generatedBy: "Bun 9.0.0" }) as never))
      .toThrow("evidence is incompatible");
  });

  it("rejects nonreproducible repeated byte measurements", () => {
    const first = report();
    const second = report({ bootstrap: { size: { js: { raw: 101, gzip: 100 }, css: { raw: 20, gzip: 15 } } } });
    expect(() => assertRepeatable(first as never, second as never, "Candidate"))
      .toThrow("measurements are not reproducible");
  });

  it("accepts repeatable measurements with the same graph identity", () => {
    expect(() => assertRepeatable(report() as never, report() as never, "Candidate")).not.toThrow();
  });
});
