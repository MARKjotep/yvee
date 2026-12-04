import { test, expect } from '@playwright/test';

// CDP heap and DOM counters are Chromium-specific and are aggregate signals,
// not a detached-node retainer inspection or proof of absence of leaks.
test('Chromium lifecycle soak returns fixture ownership to its warmed baseline', async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'CDP heap and DOM counters require Chromium');
  test.skip(process.env.YVEE_RUN_LIFECYCLE_DIAGNOSTICS !== '1', 'Exploratory CDP/GC diagnostic; run explicitly with YVEE_RUN_LIFECYCLE_DIAGNOSTICS=1');
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');

  async function settle(name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  async function cycle() {
    for (const name of ['b', 'c', 'a']) {
      await page.evaluate(path => window.fixture.app.history.navigate(path), `/${name}`);
      await settle(name);
    }
    await page.evaluate(() => window.fixture.dispose());
    expect(await page.evaluate(() => window.fixture.metrics.live)).toBe(0);
    await expect(page.locator('[data-yv]')).toHaveCount(0);
    const disposedEvents = await page.evaluate(() => {
      const before = window.fixture.metrics.globalEvents;
      window.dispatchEvent(new Event('resize'));
      return window.fixture.metrics.globalEvents - before;
    });
    expect(disposedEvents).toBe(0);
    await page.evaluate(() => window.fixture.remount());
    await settle('a');
    const ownership = await page.evaluate(() => {
      const { metrics } = window.fixture;
      const beforeResize = metrics.globalEvents, beforePage = metrics.pageEvents;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('page-resource'));
      return { live: metrics.live, pages: metrics.pages, resizeListeners: metrics.globalEvents - beforeResize, pageListeners: metrics.pageEvents - beforePage };
    });
    expect(ownership).toEqual({ live: 1, pages: 1, resizeListeners: 1, pageListeners: 1 });
    return ownership;
  }
  async function sample(ownership: Awaited<ReturnType<typeof cycle>>) {
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const connectedNodes = await page.evaluate(() => document.querySelectorAll('*').length);
    return { ownership, connectedNodes, documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners, heapUsedBytes: heap.usedSize };
  }

  // Warm up route code and the mount path before the measured baseline.
  for (let i = 0; i < 3; i++) await cycle();
  const baseline = await sample({ live: 1, pages: 1, resizeListeners: 1, pageListeners: 1 });
  const samples = [];
  for (let i = 0; i < 40; i++) samples.push(await sample(await cycle()));
  const heapRange = { min: Math.min(...samples.map(s => s.heapUsedBytes)), max: Math.max(...samples.map(s => s.heapUsedBytes)) };
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return (sorted[4] + sorted[5]) / 2;
  };
  const batchMedians = Array.from({ length: 4 }, (_, batch) => median(samples.slice(batch * 10, batch * 10 + 10).map(s => s.heapUsedBytes)));
  // Compare the last two ten-cycle batches, allowing 64 KiB of post-GC
  // variability. A strictly rising final 20 samples is not a plateau even if
  // the total increase falls within that allowance.
  const plateauToleranceBytes = 64 * 1024;
  const final20 = samples.slice(-20).map(s => s.heapUsedBytes);
  const strictlyIncreasingFinal20 = final20.every((value, index) => index === 0 || value > final20[index - 1]);
  const lastBatchGrowthBytes = batchMedians[3] - batchMedians[2];
  const plateau = lastBatchGrowthBytes <= plateauToleranceBytes && !strictlyIncreasingFinal20;
  const evidence = { baseline, samples, heapRange, batchMedians, plateauToleranceBytes, lastBatchGrowthBytes, strictlyIncreasingFinal20, plateau, limitations: 'Chromium CDP aggregate counters after forced GC; detached-node retainers are not inspected.' };
  console.log(`lifecycle soak evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-soak.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  for (const item of samples) {
    expect(item.connectedNodes).toBe(baseline.connectedNodes);
    expect(item.documents).toBe(baseline.documents);
    expect(item.nodes).toBe(baseline.nodes);
    expect(item.listeners).toBe(baseline.listeners);
  }
  expect(errors).toEqual([]);
  expect(plateau, `Heap did not plateau: ${JSON.stringify({ batchMedians, lastBatchGrowthBytes, strictlyIncreasingFinal20, plateauToleranceBytes })}`).toBe(true);
  await cdp.detach();
});
