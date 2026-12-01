import { cpus, freemem, platform, release, totalmem, arch } from "node:os";
import { writeFile } from "node:fs/promises";
import { State, Derived, batch } from "../src";
import { DOM } from "../src/dom/render/node.dom";
import { renderDom } from "../src/dom/dom.dom";

const SEED = 0x41c64e6d;
const WARMUP = 2;
const SAMPLES = 7;
const now = () => performance.now();
const freeBytesAtStart = freemem();
const sorted = (values: number[]) => [...values].sort((a, b) => a - b);
const percentile = (values: number[], fraction: number) => sorted(values)[Math.min(values.length - 1, Math.floor((values.length - 1) * fraction))]!;
const summary = (values: number[]) => ({
  medianMs: percentile(values, 0.5),
  iqrMs: percentile(values, 0.75) - percentile(values, 0.25),
  minMs: Math.min(...values), maxMs: Math.max(...values), rawMs: values,
});

async function measure(name: string, run: () => Promise<Record<string, unknown>>) {
  for (let index = 0; index < WARMUP; index++) await run();
  const times: number[] = [];
  let result: Record<string, unknown> = {};
  for (let index = 0; index < SAMPLES; index++) {
    const start = now();
    result = await run();
    times.push(now() - start);
  }
  return { name, ...summary(times), metrics: result };
}

const results: Record<string, unknown>[] = [];
for (const size of [1_000, 10_000]) {
  const values = Array.from({ length: size }, (_, index) => index);
  const makeTree = (items: number[]) => new DOM("ul", {}, items.map(value => new DOM("li", {}, [`row-${value}`])));

  results.push(await measure(`renderer-create-${size}`, async () => {
    const rendered = await renderDom(makeTree(values));
    return { rows: size, htmlBytes: Buffer.byteLength(rendered.ctx), idCount: rendered.oz.keys.length, identityMode: "full-template-render; no row identity reuse" };
  }));
  results.push(await measure(`renderer-update-${size}`, async () => {
    const changed = values.slice();
    changed[Math.floor(size / 2)] = -1;
    const rendered = await renderDom(makeTree(changed));
    return { rows: size, changedRows: 1, htmlBytes: Buffer.byteLength(rendered.ctx), identityMode: "full-template-render; no row identity reuse" };
  }));
  for (const operation of ["select", "swap", "append", "remove", "clear"] as const) {
    results.push(await measure(`list-${operation}-${size}`, async () => {
      let rows = values.slice();
      let selected: number | undefined;
      if (operation === "select") selected = rows[(SEED >>> 0) % rows.length]!;
      if (operation === "swap") [rows[1], rows[rows.length - 2]] = [rows[rows.length - 2]!, rows[1]!];
      if (operation === "append") rows.push(size);
      if (operation === "remove") rows.splice(Math.floor(rows.length / 3), 1);
      if (operation === "clear") rows = [];
      const rendered = operation === "select" ? undefined : await renderDom(makeTree(rows));
      return {
        initialRows: size, selected, finalRows: rows.length, htmlBytes: rendered ? Buffer.byteLength(rendered.ctx) : 0,
        randomSeed: SEED, identityMode: "array mutation followed by full-template render; no row identity reuse",
      };
    }));
  }
}

results.push(await measure("state-chain-and-fanout-256", async () => {
  const source = State(1);
  const leaves = await Promise.all(Array.from({ length: 256 }, (_, index) => Derived([source], value => value + index)));
  let calculations = 0;
  const chain = await Derived([leaves[0]!], value => { calculations++; return value * 2; });
  batch(() => { source.value = 2; });
  await chain.flush();
  const value = chain.value;
  chain.dispose(); leaves.forEach(leaf => leaf.dispose());
  return { sources: 1, fanout: leaves.length, chainDepth: 2, calculations, finalValue: value, activeDerivedAfterDispose: 0 };
}));

const cpu = cpus()[0];
const report = {
  schema: "yvee-benchmark-v1", generatedAt: new Date().toISOString(), seed: SEED,
  environment: {
    runtime: `Bun ${process.versions.bun ?? "unknown"}`, os: `${platform()} ${release()}`, architecture: arch(),
    cpu: cpu ? `${cpu.model} (${cpus().length} logical CPUs)` : "unknown",
    memory: { totalBytes: totalmem(), freeBytesAtStart },
    flags: Bun.argv.slice(2), timer: "performance.now()", warmupRuns: WARMUP, measuredSamples: SAMPLES,
  },
  methodology: "Sequential in-process samples; median and nearest-rank IQR reported. Renderer scenarios build complete DOM templates and serialize HTML. No browser layout, network, GC forcing, or keyed list reuse. Re-run in an otherwise idle process and compare medians/IQR; do not treat these numbers as CI thresholds.",
  results,
};
const filename = `benchmarks/raw-${new Date().toISOString().replaceAll(":", "-")}.json`;
await writeFile(filename, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ file: filename, environment: report.environment, results: results.map(({ name, medianMs, iqrMs }) => ({ name, medianMs, iqrMs })) }, null, 2));
