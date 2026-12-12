import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import budget from "./packed-route-budget.json";

type Bytes = { raw: number; gzip9: number; brotli9: number };
type Row = {
  mode: string; base: string; fixtureSha256: string;
  firstJs: Bytes; nextRegionJs: Bytes; firstUrls: string[]; nextUrls: string[];
};
type Receipt = {
  schema: number; bundler: string; compression: string;
  apps?: { version: string; sharedSha256: string; repeats: number; rows: Row[] };
};
const encodings = ["gzip9", "brotli9"] as const;
const toleratedGrowth = (before: number) => Math.max(512, Math.floor(before * .01));

function jsCount(urls: string[], label: string) {
  assert.ok(Array.isArray(urls) && urls.every(url => typeof url === "string" && url.startsWith("/")), label + ": invalid served URLs");
  assert.equal(new Set(urls).size, urls.length, label + ": duplicate served URLs");
  return urls.filter(url => url.endsWith(".js")).length;
}

function checkedBytes(value: Bytes, label: string, empty = false) {
  assert.ok(value && (["raw", ...encodings] as const).every(key => Number.isSafeInteger(value[key]) && (empty ? value[key] === 0 : value[key] > 0)),
    label + ": missing or invalid byte counts");
}

export function comparePackedRouteBudget(receipt: Receipt, reference = budget) {
  assert.equal(receipt.schema, reference.schema, "Incomparable receipt schema");
  assert.equal(receipt.bundler, reference.bundler, "Incomparable Bun version");
  assert.equal(receipt.compression, reference.compression, "Incomparable compression methodology");
  const apps = receipt.apps;
  assert.ok(apps, "Expected a packed browser receipt");
  assert.equal(apps.version, reference.browser, "Incomparable Chromium version");
  assert.equal(apps.sharedSha256, reference.workload, "Incomparable workload");
  assert.equal(apps.repeats, 2, "Expected two repeatable builds and browser runs");
  const rows = apps.rows;
  assert.ok(Array.isArray(rows) && rows.length === reference.rows.length, "Expected the exact route/mode matrix");
  const failures: string[] = [];
  const deltas: { name: string; gzip9: number; brotli9: number; firstRequests: number; nextRequests: number }[] = [];
  for (const ref of reference.rows) {
    const label = ref.mode + " " + ref.base;
    const matches = rows.filter(row => row.mode === ref.mode && row.base === ref.base);
    assert.equal(matches.length, 1, label + ": missing or duplicate case");
    const row = matches[0]!;
    assert.equal(row.fixtureSha256, ref.fixture, label + ": incomparable app source or config");
    const first = jsCount(row.firstUrls, label + ": first route");
    const next = jsCount(row.nextUrls, label + ": next region");
    assert.ok(first > 0, label + ": no cold JS requests");
    checkedBytes(row.firstJs, label + ": first route");
    checkedBytes(row.nextRegionJs, label + ": next region", next === 0);
    if (first > ref.firstRequests) failures.push(label + ": cold JS requests " + first + " > " + ref.firstRequests);
    if (next > ref.nextRequests) failures.push(label + ": new region JS requests " + next + " > " + ref.nextRequests);
    for (const e of encodings) {
      const checks = [
        ["cold", ref.first[e], row.firstJs[e]],
        ["cold + next region", ref.first[e] + ref.next[e], row.firstJs[e] + row.nextRegionJs[e]],
      ] as const;
      for (const [stage, before, after] of checks) {
        const limit = before + toleratedGrowth(before);
        if (after > limit) failures.push(label + " " + stage + " " + e + ": " + after + " > " + limit + " B");
      }
    }
    deltas.push({
      name: label, gzip9: row.firstJs.gzip9 - ref.first.gzip9, brotli9: row.firstJs.brotli9 - ref.first.brotli9,
      firstRequests: first, nextRequests: next,
    });
  }
  return { failures, deltas };
}

if (import.meta.main) {
  const [path, ...extra] = Bun.argv.slice(2);
  assert.ok(path && !extra.length, "Usage: bun scripts/check-packed-route-budget.ts <packed-receipt.json>");
  const result = comparePackedRouteBudget(JSON.parse(await readFile(path, "utf8")));
  console.table(result.deltas);
  if (result.failures.length) throw Error("Packed route size budget exceeded:\n" + result.failures.join("\n"));
  console.log("Packed route request and byte budgets passed against Yvee " + budget.reference.version);
}
