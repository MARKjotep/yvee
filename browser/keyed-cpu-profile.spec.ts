import { expect, test } from '@playwright/test';

type BenchmarkRow = {
  id: number;
  label: { value: string; flush(): Promise<void> };
  selected: { value: boolean; flush(): Promise<void> };
};

type BenchmarkFixture = {
  keyedBenchmarkItems: { value: BenchmarkRow[]; flush(): Promise<void> };
  keyedView: { flush(): Promise<void> };
  setKeyedBenchmarkMode(): void;
  makeKeyedBenchmarkRows(count: number): BenchmarkRow[];
};

declare global {
  interface Window { __keyedFixture: BenchmarkFixture; __profileRows: BenchmarkRow[] }
}

test('profiles one actual 1k-row keyed Yvee render with Chromium CPU sampling', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Chromium DevTools Profiler is used for this local diagnostic');
  test.setTimeout(120_000);

  await page.goto('/keyed');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(async () => {
    const fixture = window.__keyedFixture;
    fixture.keyedBenchmarkItems.value = [];
    fixture.setKeyedBenchmarkMode();
    await fixture.keyedView.flush();
  });

  // Prepare data outside the profile so samples describe Yvee's keyed render,
  // rather than fixture row construction.
  await page.evaluate(() => { window.__profileRows = window.__keyedFixture.makeKeyedBenchmarkRows(1_000); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1_000 });
  await cdp.send('Profiler.start');
  await page.evaluate(async () => {
    const items = window.__keyedFixture.keyedBenchmarkItems;
    items.value = window.__profileRows;
    await items.flush();
  });
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.send('Profiler.disable');
  await cdp.detach();

  const durationUs = (profile.timeDeltas as number[]).reduce((sum, delta) => sum + delta, 0);
  const frames = new Map<string, { functionName: string; url: string; line: number; column: number; samples: number }>();
  for (const node of profile.nodes as Array<{ callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number }; hitCount?: number }>) {
    const frame = node.callFrame;
    const key = `${frame.url}|${frame.functionName}|${frame.lineNumber + 1}|${frame.columnNumber + 1}`;
    const existing = frames.get(key);
    if (existing) existing.samples += node.hitCount ?? 0;
    else frames.set(key, {
      functionName: frame.functionName || '(anonymous)', url: frame.url,
      line: frame.lineNumber + 1, column: frame.columnNumber + 1, samples: node.hitCount ?? 0,
    });
  }
  const topFrames = [...frames.values()].sort((a, b) => b.samples - a.samples).slice(0, 20);
  const browserWorkloadFrames = topFrames.filter(frame => /\/client\.js(?:$|\?)/.test(frame.url));
  const rowCount = await page.locator('#keyed-benchmark-list > li').count();

  expect(rowCount).toBe(1_000);
  expect(profile.samples.length).toBeGreaterThan(0);
  expect(durationUs).toBeGreaterThan(0);
  expect(browserWorkloadFrames.length).toBeGreaterThan(0);
  console.log(`T368 Chromium CPU profile ${JSON.stringify({
    workload: 'keyed Yvee create', rows: rowCount, samplingIntervalUs: 1_000,
    sampleCount: profile.samples.length, profileSampleDurationUs: durationUs, topFrames,
  })}`);
});
