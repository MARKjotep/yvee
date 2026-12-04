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

test('observe main removals from document startup through lifecycle cycles', async ({ context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Weak reference GC probe uses Chromium CDP');
  test.setTimeout(300_000);
  const treatment = await context.newPage();
  const control = await context.newPage();
  const errors: string[] = [];

  for (const page of [treatment, control]) {
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      // WeakMap keys and WeakRefs do not retain candidate DOM nodes. Mutation
      // records and traversal results remain local to the observer callback.
      const ids = new WeakMap<Element, number>();
      const candidates: Candidate[] = [];
      const probe: Probe = { candidates, phase: 'startup' };
      Object.assign(window, { __detachedRootProbe: probe });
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
    await page.evaluate(() => {
      const node = document.createElement('div');
      document.body.append(node);
      (window as unknown as { __detachedRootProbe: Probe }).__detachedRootProbe.calibration = new WeakRef(node);
      node.remove();
    });
  }
  const treatmentCdp = await context.newCDPSession(treatment);
  const controlCdp = await context.newCDPSession(control);
  for (const cdp of [treatmentCdp, controlCdp]) await cdp.send('HeapProfiler.enable');

  async function settle(page: Page, name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }
  async function cycle(page: Page, active: boolean, number: number) {
    await page.evaluate(phase => {
      (window as unknown as { __detachedRootProbe: Probe }).__detachedRootProbe.phase = phase;
    }, `cycle-${number}`);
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
    const resize = await page.evaluate(() => {
      const before = window.fixture.metrics.globalEvents;
      window.dispatchEvent(new Event('resize'));
      return window.fixture.metrics.globalEvents - before;
    });
    expect(resize).toBe(active ? 0 : 1);
    await page.evaluate(async remount => { if (remount) await window.fixture.remount(); }, active);
    await settle(page, 'a');
  }
  async function sample(page: Page, cdp: CDPSession) {
    for (let i = 0; i < 5; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
    }
    return page.evaluate(() => {
      const probe = (window as unknown as { __detachedRootProbe: Probe }).__detachedRootProbe;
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
      };
    });
  }
  async function checkpoint(label: string) {
    return { label, treatment: await sample(treatment, treatmentCdp), control: await sample(control, controlCdp) };
  }

  const checkpoints = [await checkpoint('ready')];
  for (let i = 1; i <= 30; i++) {
    await cycle(treatment, true, i);
    await cycle(control, false, i);
    if (i === 1 || i === 30) checkpoints.push(await checkpoint(`cycle-${i}`));
  }
  const evidence = {
    checkpoints,
    limitations: 'Observer reports matching main nodes added or removed directly or within mutated subtrees, from init script onward. Readiness is recorded when each mutation batch is delivered, which may be later than the mutation itself. WeakRef sampling follows five CDP GC and event-loop rounds; collection is nondeterministic. A removed node that is still connected was reinserted and is not evidence of a currently detached node. If no candidate is removed, these observations cannot link the snapshot detachedness value to a real disconnected DOM node. The detached calibration is a collection signal, not proof that every unreferenced node must collect.',
  };
  console.log(`lifecycle detached-root evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-detached-root-probe.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  for (const checkpoint of checkpoints) {
    for (const sample of [checkpoint.treatment, checkpoint.control]) {
      expect(sample.ownership.live).toBe(1);
      expect(sample.ownership.pages).toBe(1);
      expect(sample.ownership.resizeListeners).toBe(1);
      expect(sample.ownership.pageListeners).toBe(1);
    }
  }
  expect(errors).toEqual([]);
  await treatmentCdp.detach();
  await controlCdp.detach();
});
