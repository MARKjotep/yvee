import { expect, test } from "bun:test";
import budget from "../../scripts/packed-route-budget.json";
import { comparePackedRouteBudget } from "../../scripts/check-packed-route-budget";

const receipt = () => ({
  schema: budget.schema, bundler: budget.bundler, compression: budget.compression,
  apps: { version: budget.browser, sharedSha256: budget.workload, repeats: 2, rows: budget.rows.map(row => ({
    mode: row.mode, base: row.base, fixtureSha256: row.fixture,
    firstJs: { ...row.first }, nextRegionJs: { ...row.next },
    firstUrls: Array.from({ length: row.firstRequests }, (_, index) => "/file-" + index + ".js"),
    nextUrls: Array.from({ length: row.nextRequests }, (_, index) => "/next-" + index + ".js"),
  })) },
});

test("accepts a comparable budget receipt and reports lower deltas", () => {
  const candidate = receipt();
  candidate.apps.rows[0]!.firstJs.gzip9 -= 600;
  const result = comparePackedRouteBudget(candidate);
  expect(result.failures).toEqual([]);
  expect(result.deltas[0]!.gzip9).toBe(-600);
});

test("fails on added requests and cold growth above the larger of 1% or 512 bytes", () => {
  const candidate = receipt();
  candidate.apps.rows[0]!.firstUrls.push("/new.js");
  candidate.apps.rows[0]!.firstJs.gzip9 += 513;
  const { failures } = comparePackedRouteBudget(candidate);
  expect(failures.some(f => f.includes("cold JS requests"))).toBe(true);
  expect(failures.some(f => f.includes("cold gzip9"))).toBe(true);
});

test("detects payload pushed from startup to the first region", () => {
  const candidate = receipt();
  candidate.apps.rows[0]!.nextRegionJs.brotli9 += 513;
  const { failures } = comparePackedRouteBudget(candidate);
  expect(failures.some(f => f.includes("cold + next region brotli9"))).toBe(true);
  expect(failures.some(f => f.includes(" cold brotli9"))).toBe(false);
});

test("rejects incomparable fixtures and missing rows separately from budget results", () => {
  const candidate = receipt();
  candidate.apps.rows[0]!.fixtureSha256 = "unrelated";
  expect(() => comparePackedRouteBudget(candidate)).toThrow("incomparable app");
  candidate.apps.rows.pop();
  expect(() => comparePackedRouteBudget(candidate)).toThrow("exact route/mode matrix");
});


test("allows a zero-transfer region when the cold budgets still pass", () => {
  const candidate = receipt();
  candidate.apps.rows[0]!.nextUrls = [];
  candidate.apps.rows[0]!.nextRegionJs = { raw: 0, gzip9: 0, brotli9: 0 };
  expect(comparePackedRouteBudget(candidate).failures).toEqual([]);
});
