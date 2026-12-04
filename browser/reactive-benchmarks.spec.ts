import { expect, test } from '@playwright/test';

type ReactiveSample = { elapsedMs: number; effectExecutions: number; domWrites: number };
type ReactiveScenario = {
  scenario: string;
  warmup: ReactiveSample;
  measured: ReactiveSample[];
  effectExecutions: number;
  domWrites: number;
  expectedText: string;
  timings?: { medianMs: number; iqrMs: number; rawMs: number[] };
};
type ReactiveBenchmarkWindow = Window & {
  runReactiveBenchmark(): Promise<{
    warmupCountPerScenario: number;
    measuredRepetitions: number;
    outlierPolicy: string;
    results: ReactiveScenario[];
  }>;
};

const quantile = (values: number[], fraction: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
};

test('records repeated reactive graph, batching, fan-out and large-list timings', async ({ page, browserName, browser }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const benchmark = await page.evaluate(() => (window as unknown as ReactiveBenchmarkWindow).runReactiveBenchmark());

  expect(benchmark.warmupCountPerScenario).toBe(1);
  expect(benchmark.measuredRepetitions).toBeGreaterThanOrEqual(3);
  expect(benchmark.results.map(result => result.scenario)).toEqual([
    'single-value-update',
    'derived-chain-16',
    'fan-out-128',
    'batch-32-writes-to-one-state',
    'large-list-1000-update-200-rows',
  ]);
  expect(benchmark.results.map(result => result.effectExecutions)).toEqual([1, 1, 128, 1, 200]);
  expect(benchmark.results.map(result => result.domWrites)).toEqual([1, 1, 128, 1, 200]);
  for (const result of benchmark.results) {
    expect(result.measured).toHaveLength(benchmark.measuredRepetitions);
    expect([result.warmup, ...result.measured].every(sample =>
      Number.isFinite(sample.elapsedMs) && sample.elapsedMs >= 0 &&
      sample.effectExecutions === result.effectExecutions && sample.domWrites === result.domWrites)).toBe(true);
    const rawMs = result.measured.map(sample => sample.elapsedMs);
    result.timings = {
      medianMs: quantile(rawMs, 0.5),
      iqrMs: quantile(rawMs, 0.75) - quantile(rawMs, 0.25),
      rawMs,
    };
  }
  expect(benchmark.outlierPolicy).toContain('discard none');
  console.log(`Reactive benchmark ${browserName} ${browser.version()}: ${JSON.stringify({
    browser: { name: browserName, version: browser.version() },
    context: 'same Playwright page and default browser context for every warm-up and measured sample; sequential scenarios',
    ...benchmark,
  })}`);
  expect(testInfo.project.name).toBe(browserName);
});
