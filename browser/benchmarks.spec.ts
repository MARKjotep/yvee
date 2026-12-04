import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { freemem } from 'node:os';
import { dirname } from 'node:path';

const testRunnerFreeBytesAtStart = freemem();
const operationsPerSample = 50;

type BenchmarkFixtureWindow = Window & {
  fixture: {
    app: { history: { navigate(path: string): unknown }; loading: { value: boolean } };
    metrics: { pages: number; live: number };
    dispose(): void | Promise<void>;
    remount(): Promise<unknown>;
  };
};

function quartiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (fraction: number) => sorted[Math.floor((sorted.length - 1) * fraction)]!;
  return { medianMs: at(0.5), iqrMs: at(0.75) - at(0.25), minMs: sorted[0]!, maxMs: sorted.at(-1)! };
}

test('records seeded renderer, navigation, SSR handoff, transfer and retention baselines', async ({ page, browser, browserName }, testInfo) => {
  const navigationStart = performance.now();
  const response = await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const handoffMs = performance.now() - navigationStart;
  const initialDocument = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      responseStartMs: nav?.responseStart ?? null,
      domInteractiveMs: nav?.domInteractive ?? null,
      transferSizeBytes: resources.reduce((sum, entry) => sum + (entry.transferSize ?? 0), 0),
      resourceSizes: resources.map(entry => ({ name: new URL(entry.name).pathname, transferSize: entry.transferSize, encodedBodySize: entry.encodedBodySize })),
      heap: memory ? { usedBytes: memory.usedJSHeapSize, totalBytes: memory.totalJSHeapSize } : null,
      userAgent: navigator.userAgent, platform: navigator.platform, devicePixelRatio,
    };
  });

  await page.goto('/large');
  await expect(page.locator('li')).toHaveCount(500);
  const listWorkloads: Record<string, unknown>[] = [];
  for (const size of [1_000, 10_000]) {
    const workload = await page.evaluate(async ({ requestedSize, operationsPerSample }) => {
      const list = document.createElement('ul');
      const sample: Record<string, number[]> = { create: [], update: [], select: [], swap: [], append: [], remove: [], clear: [] };
      const selectionObservations: { fromRow: string | null; toRow: string; changed: boolean; selectedRows: number }[] = [];
      const swapObservations: { left: number; right: number; changed: boolean; orderMatchesModel: boolean }[] = [];
      const measure = (key: string, fn: () => void) => {
        const start = performance.now(); fn(); sample[key]!.push(performance.now() - start);
      };
      const rows: HTMLLIElement[] = [];
      let selectedRow: HTMLLIElement | undefined;
      measure('create', () => {
        for (let index = 0; index < requestedSize; index++) {
          const row = document.createElement('li'); row.dataset.row = String(index); row.textContent = `row-${index}`; rows.push(row); list.append(row);
        }
        document.body.append(list);
      });
      for (let pass = 0; pass < 7; pass++) {
        const target = rows[Math.floor(requestedSize / 2)]!;
        const updateStart = performance.now();
        for (let operation = 0; operation < operationsPerSample; operation++) target.textContent = `updated-${pass}-${operation}`;
        sample.update!.push(performance.now() - updateStart);
        const selectionStart = performance.now();
        const selectionTargets: string[] = [];
        for (let operation = 0; operation < operationsPerSample; operation++) {
          let selectionTarget = ((0x41c64e6d + pass * operationsPerSample + operation) >>> 0) % requestedSize;
          while (rows[selectionTarget] === selectedRow) selectionTarget = (selectionTarget + 1) % requestedSize;
          const nextSelected = rows[selectionTarget]!;
          selectedRow?.removeAttribute('aria-selected');
          selectedRow = nextSelected;
          selectedRow.setAttribute('aria-selected', 'true');
          selectionTargets.push(selectedRow.dataset.row!);
        }
        const selectionSampleMs = performance.now() - selectionStart;
        sample.select!.push(selectionSampleMs);
        const selectedRows = list.querySelectorAll('[aria-selected="true"]').length;
        for (let operation = 0; operation < selectionTargets.length; operation++) {
          const fromRow = operation ? selectionTargets[operation - 1]! : selectionObservations.at(-1)?.toRow ?? null;
          const toRow = selectionTargets[operation]!;
          selectionObservations.push({ fromRow, toRow, changed: fromRow !== toRow, selectedRows });
        }

        const swapStart = performance.now();
        const swapOperations: { leftIndex: number; rightIndex: number; left: HTMLLIElement; right: HTMLLIElement; changedInDom: boolean }[] = [];
        for (let operation = 0; operation < operationsPerSample; operation++) {
          const leftIndex = (pass * operationsPerSample + operation) % Math.floor(requestedSize / 2);
          const rightIndex = requestedSize - 1 - leftIndex;
          const left = rows[leftIndex]!;
          const right = rows[rightIndex]!;
          const marker = document.createComment('swap');
          left.before(marker);
          right.before(left);
          marker.replaceWith(right);
          [rows[leftIndex], rows[rightIndex]] = [right, left];
          swapOperations.push({
            leftIndex, rightIndex, left, right,
            changedInDom: list.children[leftIndex] === right && list.children[rightIndex] === left,
          });
        }
        const swapSampleMs = performance.now() - swapStart;
        sample.swap!.push(swapSampleMs);
        const orderMatchesModel = Array.from(list.children).every((element, index) => element === rows[index]);
        for (const operation of swapOperations) {
          swapObservations.push({
            left: operation.leftIndex, right: operation.rightIndex,
            changed: operation.left !== operation.right && operation.changedInDom,
            orderMatchesModel,
          });
        }
        const appendStart = performance.now();
        for (let operation = 0; operation < operationsPerSample; operation++) {
          const row = document.createElement('li'); row.dataset.row = `appended-${pass}-${operation}`; row.textContent = row.dataset.row; rows.push(row); list.append(row);
        }
        sample.append!.push(performance.now() - appendStart);
        const removeStart = performance.now();
        for (let operation = 0; operation < operationsPerSample; operation++) {
          const row = rows.pop();
          if (row) row.remove();
        }
        sample.remove!.push(performance.now() - removeStart);
      }
      measure('clear', () => { list.replaceChildren(); });
      list.remove();
      const timing = Object.fromEntries(Object.entries(sample).map(([name, rawMs]) => {
        const sorted = [...rawMs].sort((a, b) => a - b);
        const at = (fraction: number) => sorted.length ? sorted[Math.floor((sorted.length - 1) * fraction)]! : 0;
        return [name, { medianMs: at(.5), iqrMs: at(.75) - at(.25), rawMs }];
      }));
      return { timing, selectionObservations, swapObservations };
    }, { requestedSize: size, operationsPerSample });
    const observations = workload as {
      timing: Record<string, unknown>;
      selectionObservations: { fromRow: string | null; toRow: string; changed: boolean; selectedRows: number }[];
      swapObservations: { left: number; right: number; changed: boolean; orderMatchesModel: boolean }[];
    };
    expect(observations.selectionObservations).toHaveLength(7 * operationsPerSample);
    expect(observations.selectionObservations.every(sample => sample.changed && sample.selectedRows === 1)).toBe(true);
    expect(observations.swapObservations).toHaveLength(7 * operationsPerSample);
    expect(observations.swapObservations.every(sample => sample.changed && sample.orderMatchesModel)).toBe(true);
    listWorkloads.push({
      rows: size,
      identityMode: 'native DOM row nodes are moved; the backing rows model is swapped in lockstep',
      operationTiming: 'Block milliseconds for 50 actions in each of 7 samples; create and clear are single-operation totals.',
      samples: observations.timing,
      selectionEvidence: {
        operations: observations.selectionObservations.length,
        changedSelectionCount: observations.selectionObservations.filter(sample => sample.changed).length,
        exactlyOneSelectedEachOperation: observations.selectionObservations.every(sample => sample.selectedRows === 1),
        first: observations.selectionObservations[0], last: observations.selectionObservations.at(-1),
      },
      swapEvidence: {
        operations: observations.swapObservations.length,
        changedDomOrderCount: observations.swapObservations.filter(sample => sample.changed).length,
        modelConsistentCount: observations.swapObservations.filter(sample => sample.orderMatchesModel).length,
        first: observations.swapObservations[0], last: observations.swapObservations.at(-1),
      },
    });
  }

  const routeSamples: number[] = [];
  const paths = ['/b', '/c', '/a', '/b', '/c', '/a', '/b', '/c', '/a'];
  for (const [index, path] of paths.entries()) {
    const start = await page.evaluate(() => performance.now());
    await page.evaluate(pathname => (window as BenchmarkFixtureWindow).fixture.app.history.navigate(pathname), path);
    await expect(page.locator('h1')).toHaveText(path.slice(1));
    await expect.poll(() => page.evaluate(() => (window as BenchmarkFixtureWindow).fixture.app.loading.value)).toBe(false);
    const elapsed = await page.evaluate(startTime => performance.now() - startTime, start);
    if (index >= 2) routeSamples.push(elapsed);
  }
  const retention = await page.evaluate(async () => {
    const fixture = (window as BenchmarkFixtureWindow).fixture;
    const counters = () => ({ pages: fixture.metrics.pages, live: fixture.metrics.live });
    const before = counters();
    const heap = () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
    const beforeHeap = heap();
    for (let index = 0; index < 30; index++) {
      await fixture.app.history.navigate(index % 2 ? '/a' : '/b');
      while (fixture.app.loading.value) await new Promise(resolve => setTimeout(resolve, 0));
    }
    await fixture.app.history.navigate('/a');
    while (fixture.app.loading.value) await new Promise(resolve => setTimeout(resolve, 0));
    const afterNavigationSoak = counters();
    const rootCycles: { cycle: number; beforeDispose: { pages: number; live: number }; afterDispose: { pages: number; live: number }; afterRemount: { pages: number; live: number } }[] = [];
    for (let cycle = 0; cycle < 8; cycle++) {
      const beforeDispose = counters();
      await fixture.dispose();
      await new Promise(resolve => setTimeout(resolve, 0));
      const afterDispose = counters();
      await fixture.remount();
      while (fixture.app.loading.value) await new Promise(resolve => setTimeout(resolve, 0));
      await new Promise(resolve => setTimeout(resolve, 0));
      const afterRemount = counters();
      rootCycles.push({ cycle, beforeDispose, afterDispose, afterRemount });
    }
    return {
      before, afterNavigationSoak, after: counters(), beforeHeapBytes: beforeHeap, afterHeapBytes: heap(),
      querySelectorAllElementCount: document.querySelectorAll('*').length,
      rootCycles,
      detachedNodeHeapAvailable: false,
    };
  });
  expect(retention.afterNavigationSoak.pages).toBeLessThanOrEqual(Math.max(1, retention.before.pages));
  expect(retention.afterNavigationSoak.live).toBeLessThanOrEqual(Math.max(1, retention.before.live));
  expect(retention.rootCycles.every(cycle => cycle.afterDispose.pages === 0 && cycle.afterDispose.live === 0)).toBe(true);
  expect(retention.rootCycles.every(cycle => cycle.afterRemount.pages === retention.before.pages && cycle.afterRemount.live === retention.before.live)).toBe(true);
  expect(retention.after.pages).toBe(retention.before.pages);
  expect(retention.after.live).toBe(retention.before.live);

  const raw = {
    schema: 'yvee-browser-benchmark-v1', browserName, browserVersion: browser.version(),
    seed: '0x41c64e6d', warmup: { routeTransitions: 2 }, sampleCount: { list: 7, operationsPerListSample: operationsPerSample, routeTransitions: routeSamples.length },
    environment: { testRunnerFreeBytesAtStart },
    navigation: { status: response?.status(), handoffMs, responseStartMs: initialDocument.responseStartMs, domInteractiveMs: initialDocument.domInteractiveMs },
    artifacts: initialDocument, listWorkloads,
    routing: { paths, ...quartiles(routeSamples), rawMs: routeSamples }, retention,
    limitations: ['Playwright browser process has no stable external CPU governor or forced GC.', 'Detached-node counts and heap snapshots are not exposed; Chromium used-heap values are advisory and unavailable in Firefox/WebKit.', 'List operations use native DOM for a controlled browser baseline; they do not represent Yvee keyed row reuse. SSR transfer sizes are browser cache/tool dependent.'],
  };
  const outputPath = testInfo.outputPath(`browser-${browserName}.json`);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(raw, null, 2) + '\n');
  console.log(`T014 raw benchmark ${browserName}: ${JSON.stringify(raw)}`);
});

