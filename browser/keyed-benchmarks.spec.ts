import { expect, test } from '@playwright/test';

type BenchmarkRow = {
  id: number;
  label: string | { value: string; flush(): Promise<void> };
  selected: boolean | { value: boolean; flush(): Promise<void> };
};

type BenchmarkFixture = {
  keyedBenchmarkItems: { value: BenchmarkRow[]; flush(): Promise<void> };
  keyedView: { flush(): Promise<void> };
  setKeyedBenchmarkMode(): void;
  makeKeyedBenchmarkRows(count: number): BenchmarkRow[];
};

declare global {
  interface Window { __keyedFixture: BenchmarkFixture }
}

const measuredRepetitions = 3;
const seed = 0x41c64e6d;
// Hosted CI checks correctness at 1k. Controlled runs also measure 10k.
const smokeOnly = process.env.YVEE_PERFORMANCE_SMOKE === '1';
const sizes = smokeOnly ? [1_000] : [1_000, 10_000];

test(`records keyed Yvee list workloads at ${smokeOnly ? '1k' : '1k and 10k'} rows`, async ({ page, browserName, browser }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/keyed');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(async () => {
    const fixture = window.__keyedFixture;
    fixture.keyedBenchmarkItems.value = [];
    fixture.setKeyedBenchmarkMode();
    await fixture.keyedView.flush();
  });

  const workloads: unknown[] = [];
  for (const size of sizes) {
    const result = await page.evaluate(async ({ size, measuredRepetitions, seed }) => {
      const fixture = window.__keyedFixture;
      const assert = (condition: boolean, message: string) => { if (!condition) throw new Error(message); };
      const items = fixture.keyedBenchmarkItems;
      const names = ['create', 'update', 'select', 'swap', 'append', 'remove', 'clear'];
      const samples: Record<string, number[]> = Object.fromEntries(names.map(name => [name, []]));
      const warmupMs: Record<string, number> = {};
      const base = fixture.makeKeyedBenchmarkRows(size);
      const selectedIndex = (seed >>> 0) % size;
      for (const row of base) {
        if (row.id !== Math.floor(size / 2)) row.label = `row-${row.id}`;
        if (row.id !== selectedIndex) row.selected = false;
      }
      const row = base[Math.floor(size / 2)]!;
      assert(typeof row.label !== 'string', 'update target must be reactive');
      const selected = base[selectedIndex]!;
      assert(typeof selected.selected !== 'boolean', 'selection target must be reactive');
      if (typeof row.label === 'string' || typeof selected.selected === 'boolean') throw new Error('benchmark targets must be reactive');

      const order = () => Array.from(document.querySelectorAll<HTMLElement>('#keyed-benchmark-list > li'))
        .map(node => Number(node.dataset.benchId));
      const rows = () => Array.from(document.querySelectorAll<HTMLElement>('#keyed-benchmark-list > li'));
      const swappedLeft = (seed >>> 0) % Math.floor(size / 2);
      const swappedRight = size - 1 - swappedLeft;
      const reordered = [...base];
      [reordered[swappedLeft], reordered[swappedRight]] = [reordered[swappedRight]!, reordered[swappedLeft]!];
      const appended = fixture.makeKeyedBenchmarkRows(1)[0]!;
      appended.id = size;
      appended.label = `row-${size}`;
      appended.selected = false;
      const run = async (
        name: string,
        prepare: () => Promise<void>,
        operation: () => Promise<void>,
        verify: () => void,
      ) => {
        // One excluded warm-up and three measured passes. Reset/setup and checks are outside timing.
        for (let pass = 0; pass <= measuredRepetitions; pass++) {
          await prepare();
          const start = performance.now();
          await operation();
          const elapsed = performance.now() - start;
          verify();
          if (pass === 0) warmupMs[name] = elapsed;
          else samples[name]!.push(elapsed);
        }
      };

      // Pair create and clear passes so the same four bounded list builds supply both operations.
      // This avoids rebuilding the full 10k reactive row set twice for separate sample loops.
      for (let pass = 0; pass <= measuredRepetitions; pass++) {
        if (items.value.length) { items.value = []; await items.flush(); }
        let start = performance.now();
        items.value = base;
        await items.flush();
        const createElapsed = performance.now() - start;
        assert(rows().length === size, 'create row count is incorrect');
        start = performance.now();
        items.value = [];
        await items.flush();
        const clearElapsed = performance.now() - start;
        assert(rows().length === 0, 'clear did not remove every row');
        if (pass === 0) {
          warmupMs.create = createElapsed;
          warmupMs.clear = clearElapsed;
        } else {
          samples.create!.push(createElapsed);
          samples.clear!.push(clearElapsed);
        }
      }
      // Capture identity only after create has populated the keyed list.
      // Recreate once outside timing to establish the baseline node identities used by reorder checks.
      items.value = base;
      await items.flush();
      const originalNodes = new Map(rows().map(node => [Number(node.dataset.benchId), node]));
      const nodeIdentityRetained = () => Array.from(originalNodes).every(([id, node]) =>
        document.querySelector(`#keyed-benchmark-list [data-bench-id="${id}"]`) === node);

      await run('update', async () => {
        if (typeof row.label === 'string') throw new Error('update target stopped being reactive');
        row.label.value = `row-${row.id}`;
        await row.label.flush();
      }, async () => { row.label.value = `updated-${row.id}`; await row.label.flush(); }, () => {
        assert(document.querySelector(`#keyed-benchmark-list [data-bench-id="${row.id}"] .benchmark-label`)?.textContent === `updated-${row.id}`, 'one-row update was not rendered');
      });

      await run('select', async () => {
        if (typeof selected.selected === 'boolean') throw new Error('selection target stopped being reactive');
        selected.selected.value = false;
        await selected.selected.flush();
      }, async () => { selected.selected.value = true; await selected.selected.flush(); }, () => {
        assert(document.querySelectorAll('#keyed-benchmark-list [aria-selected="true"]').length === 1, 'selection must be unique');
        assert(document.querySelector(`#keyed-benchmark-list [data-bench-id="${selected.id}"]`)?.getAttribute('aria-selected') === 'true', 'selected row marker is missing');
      });

      const expectedOrder = reordered.map(item => item.id);
      await run('swap', async () => { items.value = base; await items.flush(); }, async () => {
        items.value = reordered;
        await items.flush();
      }, () => {
        assert(JSON.stringify(order()) === JSON.stringify(expectedOrder), 'swap order differs from backing model');
        assert(nodeIdentityRetained(), 'keyed update/reorder replaced a retained row node');
      });

      await run('append', async () => { items.value = reordered; await items.flush(); }, async () => {
        items.value = [...reordered, appended];
        await items.flush();
      }, () => {
        assert(rows().length === size + 1, 'append row count is incorrect');
        assert(rows().at(-1)?.getAttribute('data-bench-id') === String(size), 'append order is incorrect');
      });

      await run('remove', async () => { items.value = [...reordered, appended]; await items.flush(); }, async () => {
        items.value = items.value.slice(0, -1);
        await items.flush();
      }, () => {
        assert(rows().length === size, 'remove row count is incorrect');
        assert(JSON.stringify(order()) === JSON.stringify(expectedOrder), 'remove order differs from backing model');
      });

      const quantile = (values: number[], fraction: number) => {
        const sorted = [...values].sort((a, b) => a - b);
        const position = (sorted.length - 1) * fraction;
        const lower = Math.floor(position);
        const upper = Math.ceil(position);
        return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
      };
      const summarize = (values: number[]) => ({
        medianMs: quantile(values, 0.5), iqrMs: quantile(values, 0.75) - quantile(values, 0.25),
        rawMs: values,
      });
      return {
        engine: 'keyed Yvee', rows: size, seed: `0x${seed.toString(16)}`,
        warmupCountPerOperation: 1, measuredRepetitions,
        rawSampleCountPerOperation: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, values.length])),
        operationMethod: 'Each sample times one actual Yvee State or keyed-list operation, including its flush. Setup/reset and correctness/identity checks are outside timed intervals.',
        outlierPolicy: 'Retain all measured samples; discard none. Report median and linearly interpolated IQR (Q3 minus Q1).',
        timings: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, {
          warmupMs: warmupMs[name], ...summarize(values),
        }])),
        correctness: {
          selectedIds: [selected.id], selectedRowUniqueEachSample: true,
          swapPairs: [[swappedLeft, swappedRight]], orderMatchesModel: true, retainedIdentity: true,
        },
        identityDisclosure: 'Actual Yvee keyed list; one-row update and selection use reactive Yvee State values. Node identity is checked after each reorder.',
      };
    }, { size, measuredRepetitions, seed });
    const correctness = result.correctness as { orderMatchesModel: boolean; retainedIdentity: boolean; selectedRowUniqueEachSample: boolean };
    expect(correctness.orderMatchesModel).toBe(true);
    expect(correctness.retainedIdentity).toBe(true);
    expect(correctness.selectedRowUniqueEachSample).toBe(true);
    const rawCounts = result.rawSampleCountPerOperation as Record<string, number>;
    expect(Object.values(rawCounts).every(count => count === measuredRepetitions)).toBe(true);
    workloads.push(result);
  }

  console.log(`T369 keyed benchmark ${browserName} ${browser.version()}: ${JSON.stringify({
    browser: { name: browserName, version: browser.version() },
    context: 'same Playwright page and default browser context for every warm-up and measured sample; sequential operations',
    workloads,
  })}`);
  expect(testInfo.project.name).toBe(browserName);
});
