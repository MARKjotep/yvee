import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// These controls compare aggregate heap behavior; they cannot identify a retainer.
test('compare Chromium lifecycle cycles with a fixture-page control', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'HeapProfiler and DOM counters require Chromium');
  test.setTimeout(300_000);
  const treatment = await context.newPage();
  const control = await context.newPage();
  const navigationControl = await context.newPage();
  const remountControl = await context.newPage();
  const errors: string[] = [];
  for (const page of [treatment, control, navigationControl, remountControl]) {
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/a');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  }
  const treatmentCdp = await context.newCDPSession(treatment);
  const controlCdp = await context.newCDPSession(control);
  const navigationControlCdp = await context.newCDPSession(navigationControl);
  const remountControlCdp = await context.newCDPSession(remountControl);
  for (const session of [treatmentCdp, controlCdp, navigationControlCdp, remountControlCdp]) await session.send('HeapProfiler.enable');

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
  async function cycle(page: Page, mode: 'lifecycle' | 'navigation' | 'remount' | 'static') {
    for (const name of mode === 'static' || mode === 'remount' ? ['a'] : ['b', 'c', 'a']) {
      await page.evaluate(({ path, navigate }) => {
        if (navigate) window.fixture.app.history.navigate(path);
      }, { path: `/${name}`, navigate: mode !== 'static' && mode !== 'remount' });
      await settle(page, mode === 'static' ? 'a' : name);
    }
    const lifecycle = mode === 'lifecycle' || mode === 'remount';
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

  // The static control remains mounted on /a. The navigation control performs
  // treatment's route transitions but stays mounted. The remount control
  // disposes/remounts on /a without navigation. These controls cannot isolate
  // all browser/JIT/cache effects from allocations caused by the test.
  for (let i = 0; i < 3; i++) {
    await cycle(treatment, 'lifecycle');
    await cycle(control, 'static');
    await cycle(navigationControl, 'navigation');
    await cycle(remountControl, 'remount');
  }
  const expected = { live: 1, pages: 1, resizeListeners: 1, pageListeners: 1 };
  const treatmentBaseline = await sample(treatment, treatmentCdp, expected);
  const controlBaseline = await sample(control, controlCdp, expected);
  const navigationControlBaseline = await sample(navigationControl, navigationControlCdp, expected);
  const remountControlBaseline = await sample(remountControl, remountControlCdp, expected);
  const treatmentSamples = [], controlSamples = [], navigationControlSamples = [], remountControlSamples = [];
  for (let i = 0; i < 100; i++) {
    treatmentSamples.push(await sample(treatment, treatmentCdp, await cycle(treatment, 'lifecycle')));
    controlSamples.push(await sample(control, controlCdp, await cycle(control, 'static')));
    navigationControlSamples.push(await sample(navigationControl, navigationControlCdp, await cycle(navigationControl, 'navigation')));
    remountControlSamples.push(await sample(remountControl, remountControlCdp, await cycle(remountControl, 'remount')));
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
    treatmentBaseline, controlBaseline, navigationControlBaseline, remountControlBaseline,
    treatmentSamples, controlSamples, navigationControlSamples, remountControlSamples,
    treatmentRange: range(treatmentSamples, treatmentBaseline.heapUsedBytes),
    controlRange: range(controlSamples, controlBaseline.heapUsedBytes),
    navigationControlRange: range(navigationControlSamples, navigationControlBaseline.heapUsedBytes),
    remountControlRange: range(remountControlSamples, remountControlBaseline.heapUsedBytes),
    treatmentTrend: trend(treatmentSamples), controlTrend: trend(controlSamples), navigationControlTrend: trend(navigationControlSamples), remountControlTrend: trend(remountControlSamples),
    limitations: 'Four interleaved pages in one Chromium context; snapshots captured after sampling for later inspection, but no retaining paths are analyzed by this test.',
  };
  const resourceTimingRetention = {} as Record<string, { entriesBeforeClear: number; heapBeforeClearBytes: number; entriesAfterClear: number; heapAfterClearBytes: number; heapDeltaBytes: number }>;
  for (const [name, page, session] of [
    ['treatment', treatment, treatmentCdp],
    ['control', control, controlCdp],
    ['navigationControl', navigationControl, navigationControlCdp],
    ['remountControl', remountControl, remountControlCdp],
  ] as const) {
    const entriesBeforeClear = await page.evaluate(() => performance.getEntriesByType('resource').length);
    await session.send('HeapProfiler.collectGarbage');
    const heapBeforeClear = await session.send('Runtime.getHeapUsage');
    await page.evaluate(() => performance.clearResourceTimings());
    await session.send('HeapProfiler.collectGarbage');
    const heapAfterClear = await session.send('Runtime.getHeapUsage');
    resourceTimingRetention[name] = {
      entriesBeforeClear,
      heapBeforeClearBytes: heapBeforeClear.usedSize,
      entriesAfterClear: await page.evaluate(() => performance.getEntriesByType('resource').length),
      heapAfterClearBytes: heapAfterClear.usedSize,
      heapDeltaBytes: heapAfterClear.usedSize - heapBeforeClear.usedSize,
    };
  }
  Object.assign(evidence, { resourceTimingRetention });
  console.log(`lifecycle diagnostic evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-diagnostics.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  const snapshots = {
    treatment: await snapshot(treatmentCdp, 'lifecycle-treatment.heapsnapshot'),
    control: await snapshot(controlCdp, 'lifecycle-control.heapsnapshot'),
    navigationControl: await snapshot(navigationControlCdp, 'lifecycle-navigation-control.heapsnapshot'),
    remountControl: await snapshot(remountControlCdp, 'lifecycle-remount-control.heapsnapshot'),
  };
  console.log(`lifecycle heap snapshot metadata: ${JSON.stringify(snapshots)}`);
  expect(snapshots.treatment.bytes).toBeGreaterThan(0);
  expect(snapshots.control.bytes).toBeGreaterThan(0);
  expect(snapshots.navigationControl.bytes).toBeGreaterThan(0);
  expect(snapshots.remountControl.bytes).toBeGreaterThan(0);
  const zeroSubscriptions = { statefuls: treatmentBaseline.stateSubscriptions.statefuls, bindingIds: 0, bindingCallbacks: 0, scopedBindings: 0, hooks: 0, loads: 0, pending: 0, listening: 0 };
  for (const item of treatmentSamples) {
    expect(item.stateSubscriptions).toEqual(treatmentBaseline.stateSubscriptions);
    expect(item.ownership.subscriptionsAfterDispose).toEqual(zeroSubscriptions);
  }
  for (const item of controlSamples) expect(item.stateSubscriptions).toEqual(controlBaseline.stateSubscriptions);
  for (const item of navigationControlSamples) expect(item.stateSubscriptions).toEqual(navigationControlBaseline.stateSubscriptions);
  for (const item of remountControlSamples) expect(item.stateSubscriptions).toEqual(remountControlBaseline.stateSubscriptions);
  for (const item of [...treatmentSamples, ...controlSamples, ...navigationControlSamples, ...remountControlSamples]) {
    expect({ live: item.ownership.live, pages: item.ownership.pages, resizeListeners: item.ownership.resizeListeners, pageListeners: item.ownership.pageListeners }).toEqual(expected);
  }
  expect(errors).toEqual([]);
  await treatmentCdp.detach(); await controlCdp.detach(); await navigationControlCdp.detach(); await remountControlCdp.detach();
});
