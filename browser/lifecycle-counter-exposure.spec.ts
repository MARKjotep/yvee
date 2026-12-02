import { test, expect, type Page, type CDPSession } from '@playwright/test';

type Candidate = {
  id: number;
  ref: WeakRef<Element>;
  added: number;
  removed: number;
  firstAddedPhase: string | null;
  firstRemovedPhase: string | null;
  removedBeforeReady: boolean;
};
type Probe = { candidates: Candidate[]; phase: string; calibration?: WeakRef<Element> };

test('compare retained original main with and without fixture counter debug exposure', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Weak reference GC probe uses Chromium CDP');
  test.setTimeout(300_000);

  const exposed = await context.newPage();
  const hidden = await context.newPage();
  const errors: Record<string, string[]> = { exposed: [], hidden: [] };

  for (const [page, label] of [[exposed, 'exposed'], [hidden, 'hidden']] as const) {
    page.on('pageerror', error => errors[label].push(error.message));
    await page.addInitScript(() => {
      // Probe state has only primitive metadata and WeakRefs. WeakMap keys,
      // mutation records and traversed nodes remain callback-local.
      const ids = new WeakMap<Element, number>();
      const candidates: Candidate[] = [];
      const probe: Probe = { candidates, phase: 'startup' };
      Object.assign(window, { __counterExposureProbe: probe });
      const observer = new MutationObserver(records => {
        const recordNode = (node: Node, kind: 'added' | 'removed') => {
          if (!(node instanceof Element)) return;
          const recordMatch = (element: Element) => {
            let id = ids.get(element);
            if (id === undefined) {
              id = candidates.length;
              ids.set(element, id);
              candidates.push({ id, ref: new WeakRef(element), added: 0, removed: 0,
                firstAddedPhase: null, firstRemovedPhase: null, removedBeforeReady: false });
            }
            const candidate = candidates[id];
            candidate[kind]++;
            if (kind === 'added' && candidate.firstAddedPhase === null) candidate.firstAddedPhase = probe.phase;
            if (kind === 'removed') {
              if (candidate.firstRemovedPhase === null) candidate.firstRemovedPhase = probe.phase;
              if (document.documentElement?.getAttribute('data-ready') !== 'yes') candidate.removedBeforeReady = true;
            }
          };
          if (node.matches('main#fixture-0')) recordMatch(node);
          node.querySelectorAll('main#fixture-0').forEach(recordMatch);
        };
        for (const record of records) {
          record.addedNodes.forEach(node => recordNode(node, 'added'));
          record.removedNodes.forEach(node => recordNode(node, 'removed'));
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });
    await page.goto('/a');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  }

  // This is the sole between-page difference. The module-level binding used
  // by the route and the mounted button remain intact on both pages.
  await hidden.evaluate(() => {
    const fixture = (window as unknown as { fixture: Record<string, unknown> }).fixture;
    delete fixture.counter;
  });
  expect(await exposed.evaluate(() => Object.hasOwn((window as unknown as { fixture: object }).fixture, 'counter'))).toBe(true);
  expect(await hidden.evaluate(() => Object.hasOwn((window as unknown as { fixture: object }).fixture, 'counter'))).toBe(false);
  for (const page of [exposed, hidden]) {
    await expect(page.locator('body > main button').first()).toHaveText('0');
    await page.evaluate(() => {
      const probe = (window as unknown as { __counterExposureProbe: Probe }).__counterExposureProbe;
      const node = document.createElement('div');
      document.body.append(node);
      probe.calibration = new WeakRef(node);
      node.remove();
    });
  }

  const exposedCdp = await context.newCDPSession(exposed);
  const hiddenCdp = await context.newCDPSession(hidden);
  for (const cdp of [exposedCdp, hiddenCdp]) await cdp.send('HeapProfiler.enable');

  async function settle(page: Page, name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  async function cycle(page: Page, number: number) {
    await page.evaluate(phase => {
      (window as unknown as { __counterExposureProbe: Probe }).__counterExposureProbe.phase = phase;
    }, `cycle-${number}`);
    for (const name of ['b', 'c', 'a']) {
      await page.evaluate(path => window.fixture.app.history.navigate(path), `/${name}`);
      await settle(page, name);
    }
    await page.evaluate(() => window.fixture.dispose());
    expect(await page.evaluate(() => window.fixture.metrics.live)).toBe(0);
    await expect(page.locator('[data-yv]')).toHaveCount(0);
    const resize = await page.evaluate(() => {
      const before = window.fixture.metrics.globalEvents;
      window.dispatchEvent(new Event('resize'));
      return window.fixture.metrics.globalEvents - before;
    });
    expect(resize).toBe(0);
    await page.evaluate(async () => { await window.fixture.remount(); });
    await settle(page, 'a');
    await expect(page.locator('body > main button').first()).toHaveText('0');
  }
  async function sample(page: Page, cdp: CDPSession) {
    for (let i = 0; i < 5; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
    }
    return page.evaluate(() => {
      const probe = (window as unknown as { __counterExposureProbe: Probe }).__counterExposureProbe;
      const candidates = probe.candidates.map(candidate => {
        const node = candidate.ref.deref();
        return { id: candidate.id, added: candidate.added, removed: candidate.removed,
          firstAddedPhase: candidate.firstAddedPhase, firstRemovedPhase: candidate.firstRemovedPhase,
          removedBeforeReady: candidate.removedBeforeReady, alive: node !== undefined,
          isConnected: node?.isConnected ?? null };
      });
      const { metrics } = window.fixture;
      const beforeResize = metrics.globalEvents, beforePage = metrics.pageEvents;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('page-resource'));
      return {
        candidates,
        counts: { observed: candidates.length, removed: candidates.filter(candidate => candidate.removed > 0).length,
          removedAliveDisconnected: candidates.filter(candidate => candidate.removed > 0 && candidate.alive && candidate.isConnected === false).length,
          removedAliveConnected: candidates.filter(candidate => candidate.removed > 0 && candidate.alive && candidate.isConnected === true).length,
          removedCollected: candidates.filter(candidate => candidate.removed > 0 && !candidate.alive).length },
        calibrationAlive: probe.calibration?.deref() !== undefined,
        ownership: { live: metrics.live, pages: metrics.pages,
          resizeListeners: metrics.globalEvents - beforeResize, pageListeners: metrics.pageEvents - beforePage,
          connectedElements: document.querySelectorAll('*').length, ownerNodes: document.querySelectorAll('[data-yv]').length },
        counterExposurePresent: Object.hasOwn((window as unknown as { fixture: object }).fixture, 'counter'),
        renderedCounter: document.querySelector('body > main button')?.textContent ?? null,
      };
    });
  }
  async function checkpoint(label: string) {
    return { label, exposed: await sample(exposed, exposedCdp), hidden: await sample(hidden, hiddenCdp) };
  }

  const checkpoints = [await checkpoint('ready')];
  for (let i = 1; i <= 30; i++) {
    await cycle(exposed, i);
    await cycle(hidden, i);
    if (i === 1 || i === 30) checkpoints.push(await checkpoint(`cycle-${i}`));
  }
  const evidence = {
    checkpoints,
    pageErrors: errors,
    limitations: 'This Chromium comparison removes only the fixture.counter debug property after readiness; the module-level counter, route binding and button remain live. Mutation observations identify matching main elements delivered in mutation batches, not exact mutation times. WeakRef samples follow five CDP GC requests each interleaved with a timer turn; collection is nondeterministic. The detached calibration checks that this sampling setup can collect a detached node, but does not prove every unreachable object must collect. Results do not establish causality, internal snapshot identity, owner attribution, cross-engine behavior or aggregate heap-growth cause.',
  };
  console.log(`lifecycle counter-exposure evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-counter-exposure.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });

  // Assert harness integrity and comparable active ownership, not either
  // retention outcome or a causal interpretation of observed differences.
  for (const checkpoint of checkpoints) {
    expect(checkpoint.exposed.counterExposurePresent).toBe(true);
    expect(checkpoint.hidden.counterExposurePresent).toBe(false);
    expect(checkpoint.exposed.renderedCounter).toBe('0');
    expect(checkpoint.hidden.renderedCounter).toBe('0');
    for (const sample of [checkpoint.exposed, checkpoint.hidden]) {
      expect(sample.counts.observed).toBeGreaterThan(0);
      expect(sample.ownership.live).toBe(1);
      expect(sample.ownership.pages).toBe(1);
      expect(sample.ownership.resizeListeners).toBe(1);
      expect(sample.ownership.pageListeners).toBe(1);
    }
  }
  expect(errors).toEqual({ exposed: [], hidden: [] });
  await exposedCdp.detach();
  await hiddenCdp.detach();
});
