import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { inspectSnapshot } from '../scripts/lifecycle-retainer-identity';

type Candidate = { ref: WeakRef<Element>; added: number; removed: number };
type Probe = { candidates: Candidate[]; calibration?: WeakRef<Element> };

test('correlate observed lifecycle roots with CDP heap identities', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Heap object identity requires Chromium CDP');
  test.setTimeout(300_000);
  const treatment = await context.newPage(), control = await context.newPage();
  const errors: string[] = [];
  for (const page of [treatment, control]) {
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const ids = new WeakMap<Element, number>(), candidates: Candidate[] = [];
      const probe: Probe = { candidates };
      Object.assign(window, { __identityProbe: probe });
      new MutationObserver(records => {
        const record = (node: Node, kind: 'added' | 'removed') => {
          if (!(node instanceof Element)) return;
          const match = (element: Element) => {
            let id = ids.get(element);
            if (id === undefined) { id = candidates.length; ids.set(element, id); candidates.push({ ref: new WeakRef(element), added: 0, removed: 0 }); }
            candidates[id]![kind]++;
          };
          if (node.matches('main#fixture-0')) match(node);
          node.querySelectorAll('main#fixture-0').forEach(match);
        };
        for (const change of records) { change.addedNodes.forEach(node => record(node, 'added')); change.removedNodes.forEach(node => record(node, 'removed')); }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/a');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
    await page.evaluate(() => {
      const node = document.createElement('div'); document.body.append(node);
      (window as unknown as { __identityProbe: Probe }).__identityProbe.calibration = new WeakRef(node); node.remove();
    });
  }
  const treatmentCdp = await context.newCDPSession(treatment), controlCdp = await context.newCDPSession(control);
  for (const cdp of [treatmentCdp, controlCdp]) {
    await cdp.send('HeapProfiler.enable');
    // Enable heap ID tracking before requesting IDs. This changes instrumentation
    // conditions, so both pages use it and the evidence flags that limitation.
    await cdp.send('HeapProfiler.startTrackingHeapObjects', { trackAllocations: false });
  }
  async function settle(page: Page, route: string) {
    await expect(page.locator('h1').first()).toHaveText(route);
    await expect(page).toHaveTitle(`Route ${route}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  const abortObservations: Array<{ controllerPresent: boolean; aborted: boolean | null; reasonConstructor: string | null; reasonName: string | null; reasonMessage: string | null; reasonStack: string | null }> = [];
  async function cycle(page: Page, active: boolean) {
    for (const route of ['b', 'c', 'a']) {
      await page.evaluate(({ route, active }) => { if (active) window.fixture.app.history.navigate(`/${route}`); }, { route, active });
      await settle(page, active ? route : 'a');
    }
    const abortObservation = await page.evaluate(active => {
      if (!active) return null;
      const fixture = window.fixture as unknown as { dispose(): void; counter?: { controller?: { signal?: AbortSignal } } };
      fixture.dispose();
      const signal = fixture.counter?.controller?.signal;
      const reason = signal?.reason as { constructor?: { name?: string }; name?: string; message?: string; stack?: string } | undefined;
      return {
        controllerPresent: !!fixture.counter?.controller,
        aborted: signal?.aborted ?? null,
        reasonConstructor: reason?.constructor?.name ?? null,
        reasonName: reason?.name ?? null,
        reasonMessage: reason?.message ?? null,
        reasonStack: typeof reason?.stack === 'string' ? reason.stack.slice(0, 600) : null,
      };
    }, active);
    if (active && abortObservation) abortObservations.push(abortObservation);
    if (active) { expect(await page.evaluate(() => window.fixture.metrics.live)).toBe(0); await expect(page.locator('[data-yv]')).toHaveCount(0); }
    const resize = await page.evaluate(() => { const before = window.fixture.metrics.globalEvents; window.dispatchEvent(new Event('resize')); return window.fixture.metrics.globalEvents - before; });
    expect(resize).toBe(active ? 0 : 1);
    await page.evaluate(async active => { if (active) await window.fixture.remount(); }, active);
    await settle(page, 'a');
  }
  async function gc(page: Page, cdp: CDPSession) {
    for (let i = 0; i < 5; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0))); }
  }
  async function heapId(cdp: CDPSession, candidate: number) {
    const group = `lifecycle-identity-${candidate}`;
    let id: string | null = null, error: string | null = null;
    try {
      const result = await cdp.send('Runtime.evaluate', { expression: `globalThis.__identityProbe.candidates[${candidate}]?.ref.deref()`, objectGroup: group, silent: true });
      if (result.exceptionDetails) error = 'Runtime.evaluate reported an exception';
      else if (result.result.objectId) id = (await cdp.send('HeapProfiler.getHeapObjectId', { objectId: result.result.objectId })).heapSnapshotObjectId;
      else error = 'candidate absent or collected before ID acquisition';
    } catch (e) { error = String(e); }
    finally { await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group }); }
    return { id, error, releasedObjectGroup: group };
  }
  async function sample(page: Page) {
    return page.evaluate(() => {
      const probe = (window as unknown as { __identityProbe: Probe }).__identityProbe;
      const candidates = probe.candidates.map((c, id) => { const node = c.ref.deref(); return { id, added: c.added, removed: c.removed, alive: !!node, isConnected: node?.isConnected ?? null }; });
      const { metrics } = window.fixture; const resize = metrics.globalEvents, pageEvents = metrics.pageEvents;
      window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('page-resource'));
      return { candidates, calibrationAlive: probe.calibration?.deref() !== undefined, ownership: { live: metrics.live, pages: metrics.pages, resizeListeners: metrics.globalEvents - resize, pageListeners: metrics.pageEvents - pageEvents } };
    });
  }
  async function snapshot(page: Page, cdp: CDPSession, label: string, ids: Record<string, string | null>) {
    await gc(page, cdp);
    const chunks: string[] = [], receive = (event: { chunk: string }) => chunks.push(event.chunk);
    cdp.on('HeapProfiler.addHeapSnapshotChunk', receive);
    try { await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); }
    finally { cdp.off('HeapProfiler.addHeapSnapshotChunk', receive); }
    const json = chunks.join('');
    await testInfo.attach(`${label}.heapsnapshot`, { body: json, contentType: 'application/json' });
    return { identities: inspectSnapshot(json, ids), sample: await sample(page) };
  }
  // Acquire each ID transiently before collection. Candidate 1 is connected at
  // cycle 1 and normally removed by cycle 2; it calibrates ID mapping/absence.
  await cycle(treatment, true); await cycle(control, false);
  const first = await heapId(treatmentCdp, 0), later = await heapId(treatmentCdp, 1), controlFirst = await heapId(controlCdp, 0);
  const treatmentIds = { startup: first.id, later: later.id }, controlIds = { startup: controlFirst.id };
  const early = { treatment: await snapshot(treatment, treatmentCdp, 'identity-treatment-one', treatmentIds), control: await snapshot(control, controlCdp, 'identity-control-one', controlIds) };
  const removedFixtureKeys = await treatment.evaluate(() => {
    const fixture = window.fixture as unknown as Record<string, unknown>;
    const preserved = new Set(['app', 'metrics', 'dispose', 'remount']);
    const removed = Object.keys(fixture).filter(key => !preserved.has(key));
    for (const key of removed) delete fixture[key];
    return { removed, keys: Object.keys(fixture), controlsPresent: ['app', 'metrics', 'dispose', 'remount'].every(key => Object.hasOwn(fixture, key)) };
  });
  expect(removedFixtureKeys.controlsPresent).toBe(true);
  expect(removedFixtureKeys.keys.sort()).toEqual(['app', 'dispose', 'metrics', 'remount']);
  const wrappersReplaced = await treatment.evaluate(() => {
    const fixture = window.fixture as unknown as {
      app: { dispose(): void; render(): Promise<unknown> };
      dispose(): void;
      remount(): Promise<void>;
    };
    fixture.dispose = () => fixture.app.dispose();
    fixture.remount = async () => { await fixture.app.render(); };
    return { directDispose: true, directRemount: true };
  });
  expect(wrappersReplaced).toEqual({ directDispose: true, directRemount: true });
  const keyedFixtureRemoved = await treatment.evaluate(() => {
    delete (window as unknown as { __keyedFixture?: unknown }).__keyedFixture;
    return !Object.hasOwn(window, '__keyedFixture');
  });
  expect(keyedFixtureRemoved).toBe(true);
  for (let i = 2; i <= 30; i++) { await cycle(treatment, true); await cycle(control, false); }
  const late = { treatment: await snapshot(treatment, treatmentCdp, 'identity-treatment-thirty', treatmentIds), control: await snapshot(control, controlCdp, 'identity-control-thirty', controlIds) };
  const evidence = { acquisition: { treatmentStartup: first, treatmentLater: later, controlStartup: controlFirst }, removedFixtureKeys, wrappersReplaced, keyedFixtureRemoved, abortObservations, early, late, errors,
    interpretation: 'CDP heap IDs are compared to snapshot node IDs, not names. Mapping is supported only when a connected reference maps successfully and agrees with its sampled liveness; absent ID alone can reflect collection or protocol limitations. Runtime object groups are released before every GC/snapshot; returned evidence contains primitives only. Heap object tracking is active on both pages; snapshots and instrumentation may alter retention. Non-weak paths through internal/hidden edges, global handles, or browser internals are not proof of source ownership. Inspect any possible instrumentation artifact. WeakRef liveness is nondeterministic; calibration and later removed candidate provide controls.' };
  console.log(`lifecycle identity evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-identity-evidence.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  for (const checkpoint of [early, late]) for (const result of [checkpoint.treatment, checkpoint.control]) {
    expect(result.sample.ownership).toEqual({ live: 1, pages: 1, resizeListeners: 1, pageListeners: 1 });
  }
  expect(errors).toEqual([]);
  await treatmentCdp.detach(); await controlCdp.detach();
});
