import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

test('capture early and late lifecycle retainers alongside a mounted control', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Heap snapshots require Chromium CDP');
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
  for (const cdp of [treatmentCdp, controlCdp]) await cdp.send('HeapProfiler.enable');

  async function settle(page: Page, name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  async function cycle(page: Page, active: boolean) {
    for (const name of ['b', 'c', 'a']) {
      await page.evaluate(({ path, navigate }) => {
        if (navigate) window.fixture.app.history.navigate(path);
      }, { path: `/${name}`, navigate: active });
      await settle(page, active ? name : 'a');
    }
    await page.evaluate(dispose => { if (dispose) window.fixture.dispose(); }, active);
    if (active) {
      expect(await page.evaluate(() => window.fixture.metrics.live)).toBe(0);
      await expect(page.locator('[data-yv]')).toHaveCount(0);
    }
    const resizeWhileStopped = await page.evaluate(() => {
      const before = window.fixture.metrics.globalEvents;
      window.dispatchEvent(new Event('resize'));
      return window.fixture.metrics.globalEvents - before;
    });
    expect(resizeWhileStopped).toBe(active ? 0 : 1);
    await page.evaluate(async remount => { if (remount) await window.fixture.remount(); }, active);
    await settle(page, 'a');
  }
  async function observe(page: Page, cdp: CDPSession) {
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const fixture = await page.evaluate(() => {
      const { metrics } = window.fixture;
      const resize = metrics.globalEvents, pageEvent = metrics.pageEvents;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('page-resource'));
      return { connectedElements: document.querySelectorAll('*').length, ownerNodes: document.querySelectorAll('[data-yv]').length,
        live: metrics.live, pages: metrics.pages, resizeListeners: metrics.globalEvents - resize, pageListeners: metrics.pageEvents - pageEvent };
    });
    expect(fixture.live).toBe(1); expect(fixture.pages).toBe(1);
    expect(fixture.resizeListeners).toBe(1); expect(fixture.pageListeners).toBe(1);
    return { heapUsedBytes: heap.usedSize, documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners, ...fixture };
  }
  async function snapshot(cdp: CDPSession, name: string) {
    const chunks: string[] = [];
    const receive = (event: { chunk: string }) => chunks.push(event.chunk);
    cdp.on('HeapProfiler.addHeapSnapshotChunk', receive);
    try {
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    } finally { cdp.off('HeapProfiler.addHeapSnapshotChunk', receive); }
    const path = testInfo.outputPath(name);
    const bytes = Buffer.from(chunks.join(''));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
    await testInfo.attach(name, { path, contentType: 'application/json' });
    expect(bytes.byteLength).toBeGreaterThan(0);
    return { path, bytes: bytes.byteLength, chunks: chunks.length };
  }
  async function checkpoint(label: string, measuredCycles: number) {
    const treatmentCounts = await observe(treatment, treatmentCdp);
    const controlCounts = await observe(control, controlCdp);
    const treatmentSnapshot = await snapshot(treatmentCdp, `treatment-${label}.heapsnapshot`);
    const controlSnapshot = await snapshot(controlCdp, `control-${label}.heapsnapshot`);
    return { label, measuredCycles, treatmentCounts, controlCounts, treatmentSnapshot, controlSnapshot };
  }

  // Both pages receive the same polling and observations. The control never
  // navigates or unmounts; snapshotting itself may affect later measurements.
  for (let i = 0; i < 3; i++) { await cycle(treatment, true); await cycle(control, false); }
  const checkpoints = [await checkpoint('warm', 0)];
  await cycle(treatment, true); await cycle(control, false);
  checkpoints.push(await checkpoint('one', 1));
  for (let i = 1; i < 30; i++) { await cycle(treatment, true); await cycle(control, false); }
  checkpoints.push(await checkpoint('late', 30));
  const evidence = { checkpoints, limitations: 'CDP DOM counters may be renderer-wide. Snapshot detachedness and retaining paths require separate inspection; snapshot capture can affect later checkpoints.' };
  console.log(`lifecycle retainer probe: ${JSON.stringify(evidence)}`);
  const evidencePath = testInfo.outputPath('retainer-probe.json');
  await writeFile(evidencePath, JSON.stringify(evidence, null, 2));
  await testInfo.attach('retainer-probe.json', { path: evidencePath, contentType: 'application/json' });
  expect(errors).toEqual([]);
  await treatmentCdp.detach(); await controlCdp.detach();
});
