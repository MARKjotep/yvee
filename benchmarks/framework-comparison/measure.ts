import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { freemem, cpus, platform, release, arch, totalmem } from 'node:os';
import { chromium, firefox, webkit } from 'playwright';

const browserName = process.env.FRAMEWORK_COMPARISON_BROWSER ?? 'chromium';
const browserTypes = { chromium, firefox, webkit } as const;
if (!Object.hasOwn(browserTypes, browserName)) {
  throw new Error(`Unsupported FRAMEWORK_COMPARISON_BROWSER: ${browserName}. Expected chromium, firefox, or webkit.`);
}
const browserType = browserTypes[browserName as keyof typeof browserTypes];

const here = dirname(new URL(import.meta.url).pathname);
const buildDir = join(here, 'build');
const manifest = JSON.parse(await readFile(join(buildDir, 'manifest.json'), 'utf8'));
const byFile = new Map<string, Uint8Array>();
for (const bundle of manifest.bundles) byFile.set(bundle.file, new Uint8Array(await Bun.file(join(buildDir, bundle.file)).arrayBuffer()));
const html = (bundle: string) => `<!doctype html><html><head><meta charset="utf-8"><title>Framework comparison fixture</title></head><body><main id="app"></main><script type="module" src="/assets/${bundle}"></script><script>window.addEventListener('load', async () => { const query = new URLSearchParams(location.search); window.comparisonApp = await window.mountComparisonApp(document.querySelector('#app'), query.get('keyed') === 'true', query.get('syntheticPositional') === 'true'); window.comparisonReady = true; });</script></body></html>`;
const server = Bun.serve({
  port: Number(process.env.FRAMEWORK_COMPARISON_PORT ?? 39871),
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/assets/')) {
      const file = decodeURIComponent(url.pathname.slice('/assets/'.length));
      const bytes = byFile.get(file);
      return bytes
        ? new Response(bytes, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } })
        : new Response('Not found', { status: 404 });
    }
    const fixture = url.pathname.match(/^\/fixture\/([^/]+)$/)?.[1];
    if (fixture && byFile.has(fixture)) return new Response(html(fixture), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    return new Response('Not found', { status: 404 });
  },
});

const freeAtStart = freemem();
const cases: { name: string; bundle: string; keyed: boolean; keyedIdentity: boolean; syntheticPositional?: boolean }[] = [
  { name: 'vanilla-unkeyed', bundle: 'vanilla-entry.js', keyed: false, keyedIdentity: false },
  { name: 'preact-unkeyed', bundle: 'preact-entry.js', keyed: false, keyedIdentity: false },
  { name: 'preact-keyed', bundle: 'preact-entry.js', keyed: true, keyedIdentity: true },
  { name: 'react-unkeyed', bundle: 'react-entry.js', keyed: false, keyedIdentity: false },
  { name: 'react-keyed', bundle: 'react-entry.js', keyed: true, keyedIdentity: true },
  { name: 'vue-unkeyed', bundle: 'vue-entry.js', keyed: false, keyedIdentity: false },
  { name: 'vue-keyed', bundle: 'vue-entry.js', keyed: true, keyedIdentity: true },
  { name: 'svelte-unkeyed', bundle: 'svelte-unkeyed-entry.js', keyed: false, keyedIdentity: false },
  { name: 'svelte-keyed', bundle: 'svelte-keyed-entry.js', keyed: true, keyedIdentity: true },
  { name: 'solid-unkeyed', bundle: 'solid-unkeyed-entry.js', keyed: false, keyedIdentity: false },
  { name: 'solid-keyed', bundle: 'solid-keyed-entry.js', keyed: true, keyedIdentity: true },
  { name: 'yvee-keyed', bundle: 'yvee-entry.js', keyed: true, keyedIdentity: true },
  { name: 'yvee-synthetic-positional', bundle: 'yvee-entry.js', keyed: true, keyedIdentity: false, syntheticPositional: true },
  { name: 'yvee-unkeyed', bundle: 'yvee-unkeyed-entry.js', keyed: false, keyedIdentity: false },
];
const results: Record<string, unknown>[] = [];
const sorted = (values: number[]) => [...values].sort((a, b) => a - b);
const summary = (rawMs: number[]) => {
  const values = sorted(rawMs);
  const at = (p: number) => values[Math.floor((values.length - 1) * p)] ?? 0;
  return { medianMs: at(.5), iqrMs: at(.75) - at(.25), rawMs };
};

let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let browserVersion: string | undefined;
try {
  browser = await browserType.launch({ headless: true });
  browserVersion = browser.version();
  for (const fixture of cases) {
    const page = await browser.newPage();
    await page.goto(`${server.url}fixture/${fixture.bundle}?keyed=${fixture.keyed}&syntheticPositional=${fixture.syntheticPositional === true}`);
    await page.waitForFunction(() => window.comparisonReady === true);
    const report = await page.evaluate(async ({ fixtureName, keyedIdentity, syntheticPositional }) => {
      const app = window.comparisonApp!;
      const operations = Object.fromEntries(['create', 'update', 'select', 'swap', 'append', 'remove', 'clear'].map(name => [name, { apiMs: [] as number[], elapsedThroughFrameMs: [] as number[] }]));
      let positionalSwapRetainedNodesVerified = !syntheticPositional;
      const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const rowsFor = (size: number) => Array.from({ length: size }, (_, id) => ({ id, label: `row-${id}` }));
      const apply = async (name: string, rows: { id: number; label: string; selected?: boolean }[]) => {
        const start = performance.now();
        app.setRows(rows);
        const apiMs = performance.now() - start;
        await frames();
        const elapsedThroughFrameMs = performance.now() - start;
        operations[name]!.apiMs.push(apiMs);
        operations[name]!.elapsedThroughFrameMs.push(elapsedThroughFrameMs);
      };
      const assertRows = (count: number) => {
        const actual = [...document.querySelectorAll<HTMLLIElement>('li')];
        if (actual.length !== count) throw Error(`${fixtureName}: expected ${count} rows, got ${actual.length}`);
        return actual;
      };
      const exercise = async (sample: number, size: number) => {
        const initial = rowsFor(size);
        await apply('create', initial);
        const rows = assertRows(size);
        if (rows[0]?.textContent !== 'row-0' || rows[size - 1]?.textContent !== `row-${size - 1}`) throw Error(`${fixtureName}: create output mismatch`);

        const middle = Math.floor(size / 2);
        const changed = initial.slice(); changed[middle] = { id: middle, label: `updated-${sample}` };
        await apply('update', changed);
        assertRows(size);
        if (document.querySelector(`[data-row="${middle}"]`)?.textContent !== `updated-${sample}`) throw Error(`${fixtureName}: update was not committed`);

        const selectedIndex = Math.min(777, size - 1);
        const selected = changed.map((row, index) => ({ ...row, selected: index === selectedIndex }));
        await apply('select', selected);
        if (document.querySelectorAll('[aria-selected="true"]').length !== 1 || document.querySelector(`[data-row="${selectedIndex}"]`)?.getAttribute('aria-selected') !== 'true') throw Error(`${fixtureName}: selection invariant failed`);

        const left = 1;
        const right = size - 2;
        const before = document.querySelector(`[data-row="${left}"]`);
        const beforeLeftPosition = assertRows(size)[left];
        const beforeRightPosition = assertRows(size)[right];
        const swapped = selected.slice(); [swapped[left], swapped[right]] = [swapped[right]!, swapped[left]!];
        await apply('swap', swapped);
        const swappedNodes = assertRows(size);
        if (swappedNodes[left]?.getAttribute('data-row') !== String(right) || swappedNodes[right]?.getAttribute('data-row') !== String(left)) throw Error(`${fixtureName}: swap order mismatch`);
        const identityPreserved = document.querySelector(`[data-row="${left}"]`) === before;
        if (keyedIdentity && !identityPreserved) throw Error(`${fixtureName}: keyed swap did not preserve row node identity`);
        const positionalIdentityPreserved = swappedNodes[left] === beforeLeftPosition && swappedNodes[right] === beforeRightPosition;
        if (syntheticPositional && !positionalIdentityPreserved) throw Error(`${fixtureName}: positional swap did not retain nodes at their list positions`);
        if (syntheticPositional) positionalSwapRetainedNodesVerified = true;

        const appended = swapped.concat({ id: size, label: `row-${size}` });
        await apply('append', appended);
        if (assertRows(size + 1)[size]?.textContent !== `row-${size}`) throw Error(`${fixtureName}: append mismatch`);

        await apply('remove', appended.slice(0, -1));
        const remaining = assertRows(size);
        if (remaining.some(row => row.getAttribute('data-row') === String(size)) || document.querySelector(`[data-row="${size}"]`)) throw Error(`${fixtureName}: remove retained the appended row`);
        if (remaining[0]?.getAttribute('data-row') !== '0' || remaining.at(-1)?.getAttribute('data-row') !== String(size - 1)) throw Error(`${fixtureName}: remove changed retained row order`);
        await apply('clear', []);
        assertRows(0);
      };
      for (let warmup = 0; warmup < 2; warmup++) await exercise(-warmup - 1, 500);
      for (const times of Object.values(operations)) { times.apiMs.length = 0; times.elapsedThroughFrameMs.length = 0; }
      for (let sample = 0; sample < 7; sample++) {
        await exercise(sample, 1_000);
      }
      const summarize = (values: number[]) => {
        const ordered = [...values].sort((a, b) => a - b);
        const at = (p: number) => ordered[Math.floor((ordered.length - 1) * p)] ?? 0;
        return { medianMs: at(.5), iqrMs: at(.75) - at(.25), rawMs: values };
      };
      return {
        name: fixtureName, ...(syntheticPositional ? { syntheticPositional: true } : {}), rows: 1_000, warmupRunsPerOperation: 2, measuredSamples: 7,
        timing: Object.fromEntries(Object.entries(operations).map(([name, times]) => [name, { api: summarize(times.apiMs), elapsedFromApiStartThroughNextFrame: summarize(times.elapsedThroughFrameMs) }])),
        correctness: { createUpdate: true, oneSelectedRow: true, swapOrder: true, keyedSwapRetainedNode: keyedIdentity, ...(syntheticPositional ? { positionalSwapRetainedNodes: positionalSwapRetainedNodesVerified } : {}), appendRemove: true, clear: true },
        methodology: 'Each operation is warmed up twice with a 500-row sequence. Each measured sample records synchronous setRows API duration and total elapsed time from before setRows through the next animation frame; assertions check committed DOM. Seven measured samples. The total includes API call plus scheduling/rendering through a frame and is noisy.',
      };
    }, { fixtureName: fixture.name, keyedIdentity: fixture.keyedIdentity, syntheticPositional: fixture.syntheticPositional === true });
    results.push(report);
    await page.close();
  }
} finally {
  await browser?.close();
  server.stop();
}

const firstCpu = cpus()[0];
const raw = {
  schema: `yvee-framework-comparison-${browserName}-v1`, generatedAt: new Date().toISOString(),
  environment: { runtime: `Bun ${process.versions.bun}`, browser: browserName, browserVersion, os: `${platform()} ${release()}`, architecture: arch(), cpu: firstCpu ? `${firstCpu.model} (${cpus().length} logical CPUs)` : 'unknown', totalMemoryBytes: totalmem(), freeMemoryBytesAtStart: freeAtStart, headless: true },
  buildManifest: manifest, fixtures: results,
  exclusions: ['Solid is included through separate keyed and unkeyed production fixtures: keyed rows use stable row IDs, while For keyed=false uses positional item identity.', 'Yvee keyed uses its actual keyed() descriptor and mountRoot() API. Yvee unkeyed updates an ordinary State-bound JSX child array and does not assert stable-ID row identity. The separate synthetic positional fixture derives keys from current list positions; it is not a native unkeyed Yvee list API.'],
};
const timestamp = new Date().toISOString().replaceAll(':', '-');
let filename = `raw-${browserName}-${timestamp}.json`;
let collision = 1;
while (true) {
  try {
    await writeFile(join(here, filename), `${JSON.stringify(raw, null, 2)}\n`, { flag: 'wx' });
    break;
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
    filename = `raw-${browserName}-${timestamp}-${collision++}.json`;
  }
}
console.log(JSON.stringify({ file: filename, environment: raw.environment, fixtures: results.map(result => (result as { name: string }).name) }, null, 2));

declare global {
  interface Window { mountComparisonApp: (root: HTMLElement, keyed: boolean, syntheticPositional?: boolean) => { setRows(rows: { id: number; label: string; selected?: boolean }[]): void; dispose(): void } | Promise<{ setRows(rows: { id: number; label: string; selected?: boolean }[]): void; dispose(): void }>; comparisonApp?: { setRows(rows: { id: number; label: string; selected?: boolean }[]): void; dispose(): void }; comparisonReady?: boolean }
}
