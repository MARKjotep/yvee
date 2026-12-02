import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// These controls compare aggregate heap behavior; they cannot identify a retainer.
test('compare Chromium lifecycle cycles with a fixture-page control', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'HeapProfiler and DOM counters require Chromium');
  test.setTimeout(300_000);
  const treatment = await context.newPage();
  const control = await context.newPage();
  const errors: string[] = [];
  for (const page of [treatment, control]) {
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/a');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  }
  const treatmentCdp = await context.newCDPSession(treatment);
  const controlCdp = await context.newCDPSession(control);
  for (const session of [treatmentCdp, controlCdp]) await session.send('HeapProfiler.enable');

  async function settle(page: Page, name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  async function stateSubscriptions(page: Page) {
    return page.evaluate(() => {
      const fixture = window.fixture as unknown as Record<string, unknown>;
      const keyed = (window as unknown as { __keyedFixture?: Record<string, unknown> }).__keyedFixture;
      const found = new Set<object>();
      const visited = new Set<object>();
      const visit = (value: unknown, depth: number) => {
        if (!value || typeof value !== 'object' || depth > 8 || visited.has(value)) return;
        visited.add(value);
        const candidate = value as Record<string, unknown>;
        if (typeof candidate.listen === 'function' && 'value' in candidate) { found.add(value); return; }
        if (Array.isArray(value)) { for (const item of value) visit(item, depth + 1); return; }
        if (Object.getPrototypeOf(value) === Object.prototype) {
          for (const item of Object.values(candidate)) visit(item, depth + 1);
        }
      };
      visit(fixture, 0);
      visit(keyed, 0);
      let bindingIds = 0, bindingCallbacks = 0, scopedBindings = 0;
      let hooks = 0, loads = 0, pending = 0, listening = 0;
      for (const value of found) {
        const state = value as Record<string, unknown>;
        const states = state.states instanceof Map ? state.states : new Map();
        bindingIds += states.size;
        for (const entries of states.values()) if (entries instanceof Map) bindingCallbacks += entries.size;
        scopedBindings += state.scopedStates instanceof Map ? state.scopedStates.size : 0;
        hooks += state.hooks instanceof Map ? state.hooks.size : 0;
        loads += state.loads instanceof Map ? state.loads.size : 0;
        pending += state.pending instanceof Set ? state.pending.size : 0;
        if (state.listening === true) listening++;
      }
      return { statefuls: found.size, bindingIds, bindingCallbacks, scopedBindings, hooks, loads, pending, listening };
    });
  }
  async function cycle(page: Page, lifecycle: boolean) {
    for (const name of ['b', 'c', 'a']) {
      await page.evaluate(({ path, navigate }) => {
        if (navigate) window.fixture.app.history.navigate(path);
      }, { path: `/${name}`, navigate: lifecycle });
      await settle(page, lifecycle ? name : 'a');
    }
    await page.evaluate(dispose => { if (dispose) window.fixture.dispose(); }, lifecycle);
    if (lifecycle) {
      expect(await page.evaluate(() => window.fixture.metrics.live)).toBe(0);
      await expect(page.locator('[data-yv]')).toHaveCount(0);
    }
    const subscriptionsAfterDispose = lifecycle ? await stateSubscriptions(page) : undefined;
    const disposedResize = await page.evaluate(() => {
      const before = window.fixture.metrics.globalEvents;
      window.dispatchEvent(new Event('resize'));
      return window.fixture.metrics.globalEvents - before;
    });
    expect(disposedResize).toBe(lifecycle ? 0 : 1);
    await page.evaluate(async remount => { if (remount) await window.fixture.remount(); }, lifecycle);
    await settle(page, 'a');
    const ownership = await page.evaluate(() => {
      const { metrics } = window.fixture;
      const beforeResize = metrics.globalEvents, beforePage = metrics.pageEvents;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('page-resource'));
      return { live: metrics.live, pages: metrics.pages, resizeListeners: metrics.globalEvents - beforeResize, pageListeners: metrics.pageEvents - beforePage };
    });
    return { ...ownership, ...(subscriptionsAfterDispose ? { subscriptionsAfterDispose } : {}) };
  }
  async function sample(page: Page, session: CDPSession, ownership: Awaited<ReturnType<typeof cycle>>) {
    await session.send('HeapProfiler.collectGarbage');
    const heap = await session.send('Runtime.getHeapUsage');
    const dom = await session.send('Memory.getDOMCounters');
    const connectedElements = await page.evaluate(() => document.querySelectorAll('*').length);
    return { heapUsedBytes: heap.usedSize, connectedElements, documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners, ownership, stateSubscriptions: await stateSubscriptions(page) };
  }
  async function snapshot(session: CDPSession, name: string) {
    const chunks: string[] = [];
    const receive = (event: { chunk: string }) => chunks.push(event.chunk);
    session.on('HeapProfiler.addHeapSnapshotChunk', receive);
    try {
      await session.send('HeapProfiler.collectGarbage');
      await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    } finally {
      session.off('HeapProfiler.addHeapSnapshotChunk', receive);
    }
    const path = testInfo.outputPath(name);
    const data = Buffer.from(chunks.join(''));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
    await testInfo.attach(name, { path, contentType: 'application/json' });
    return { path, chunks: chunks.length, bytes: data.byteLength };
  }

  // The control performs equivalent Playwright polling, evaluation and sampling,
  // but keeps the fixture mounted on /a. This cannot isolate all instrumentation
  // or browser cache effects from allocations caused by navigation and remounting.
  for (let i = 0; i < 3; i++) { await cycle(treatment, true); await cycle(control, false); }
  const expected = { live: 1, pages: 1, resizeListeners: 1, pageListeners: 1 };
  const treatmentBaseline = await sample(treatment, treatmentCdp, expected);
  const controlBaseline = await sample(control, controlCdp, expected);
  const treatmentSamples = [], controlSamples = [];
  for (let i = 0; i < 100; i++) {
    treatmentSamples.push(await sample(treatment, treatmentCdp, await cycle(treatment, true)));
    controlSamples.push(await sample(control, controlCdp, await cycle(control, false)));
  }
  const range = (samples: typeof treatmentSamples, baseline: number) => ({
    min: Math.min(...samples.map(s => s.heapUsedBytes)), max: Math.max(...samples.map(s => s.heapUsedBytes)),
    endDelta: samples[samples.length - 1].heapUsedBytes - baseline,
  });
  const trend = (samples: typeof treatmentSamples) => {
    const heaps = samples.map(s => s.heapUsedBytes);
    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      return (sorted[4] + sorted[5]) / 2;
    };
    const batchMedians = Array.from({ length: 10 }, (_, i) => median(heaps.slice(i * 10, i * 10 + 10)));
    return {
      batchMedians,
      lastBatchMedianDelta: batchMedians[9] - batchMedians[8],
      finalHalfMedianDelta: batchMedians[9] - batchMedians[5],
      finalHalfRange: { min: Math.min(...heaps.slice(50)), max: Math.max(...heaps.slice(50)) },
      last20: heaps.slice(-20),
    };
  };
  const evidence = {
    treatmentBaseline, controlBaseline, treatmentSamples, controlSamples,
    treatmentRange: range(treatmentSamples, treatmentBaseline.heapUsedBytes),
    controlRange: range(controlSamples, controlBaseline.heapUsedBytes),
    treatmentTrend: trend(treatmentSamples), controlTrend: trend(controlSamples),
    limitations: 'Two interleaved pages in one Chromium context; snapshots captured after sampling for later inspection, but no retaining paths are analyzed by this test.',
  };
  console.log(`lifecycle diagnostic evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-diagnostics.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  const snapshots = {
    treatment: await snapshot(treatmentCdp, 'lifecycle-treatment.heapsnapshot'),
    control: await snapshot(controlCdp, 'lifecycle-control.heapsnapshot'),
  };
  console.log(`lifecycle heap snapshot metadata: ${JSON.stringify(snapshots)}`);
  expect(snapshots.treatment.bytes).toBeGreaterThan(0);
  expect(snapshots.control.bytes).toBeGreaterThan(0);
  const zeroSubscriptions = { statefuls: treatmentBaseline.stateSubscriptions.statefuls, bindingIds: 0, bindingCallbacks: 0, scopedBindings: 0, hooks: 0, loads: 0, pending: 0, listening: 0 };
  for (const item of treatmentSamples) {
    expect(item.stateSubscriptions).toEqual(treatmentBaseline.stateSubscriptions);
    expect(item.ownership.subscriptionsAfterDispose).toEqual(zeroSubscriptions);
  }
  for (const item of controlSamples) expect(item.stateSubscriptions).toEqual(controlBaseline.stateSubscriptions);
  for (const item of [...treatmentSamples, ...controlSamples]) {
    expect({ live: item.ownership.live, pages: item.ownership.pages, resizeListeners: item.ownership.resizeListeners, pageListeners: item.ownership.pageListeners }).toEqual(expected);
  }
  expect(errors).toEqual([]);
  await treatmentCdp.detach(); await controlCdp.detach();
});
