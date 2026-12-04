import { test, expect } from '@playwright/test';

type WeakSetRecord = { root: WeakRef<Element>; descendants: WeakRef<Element>[] };
type WeakProbe = { sets: Record<string, WeakSetRecord>; control?: WeakRef<Element> };
type Disconnection = {
  rootAvailable: boolean;
  rootIsConnected: boolean | null;
  descendants: { available: boolean; isConnected: boolean | null }[];
};

test('observe the disposed generated main through weak references after forced GC', async ({ page, context, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Weak reference GC probe uses Chromium CDP');
  test.skip(process.env.YVEE_RUN_LIFECYCLE_DIAGNOSTICS !== '1', 'Exploratory CDP/GC diagnostic; run explicitly with YVEE_RUN_LIFECYCLE_DIAGNOSTICS=1');
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  const cdp = await context.newCDPSession(page);
  await cdp.send('HeapProfiler.enable');

  async function settle(name: string) {
    await expect(page.locator('h1').first()).toHaveText(name);
    await expect(page).toHaveTitle(`Route ${name}`);
    await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  }

  async function routeSweep() {
    for (const name of ['b', 'c', 'a']) {
      await page.evaluate(path => window.fixture.app.history.navigate(path), `/${name}`);
      await settle(name);
    }
  }

  async function capture(label: 'first' | 'late') {
    return page.evaluate(name => {
      const state = (window as unknown as { __weakRetainerProbe: WeakProbe }).__weakRetainerProbe;
      const root = document.querySelector('main#fixture-0');
      if (!root) throw new Error('Generated main#fixture-0 was not found');
      const descendants = Array.from(root.querySelectorAll('h1, button, a, p, div')).slice(0, 7);
      state.sets[name] = { root: new WeakRef(root), descendants: descendants.map(node => new WeakRef(node)) };
      return { targetFound: true, hasDataYv: root.hasAttribute('data-yv'), descendantsCaptured: descendants.length };
    }, label);
  }

  async function disposeCheckAndRemount(label: 'first' | 'late') {
    // Dispose and inspect WeakRefs in one page task so disconnection is checked
    // before remounting. Only primitive values cross the Playwright boundary.
    const disconnection = await page.evaluate(name => {
      const fixture = window.fixture;
      const state = (window as unknown as { __weakRetainerProbe: WeakProbe }).__weakRetainerProbe;
      fixture.dispose();
      const refs = state.sets[name];
      const root = refs.root.deref();
      const descendants = refs.descendants.map(ref => {
        const node = ref.deref();
        return { available: node !== undefined, isConnected: node?.isConnected ?? null };
      });
      return {
        rootAvailable: root !== undefined,
        rootIsConnected: root?.isConnected ?? null,
        descendants,
      } satisfies Disconnection;
    }, label);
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
    return disconnection;
  }

  async function ownership() {
    return page.evaluate(() => {
      const { metrics } = window.fixture;
      const beforeResize = metrics.globalEvents, beforePage = metrics.pageEvents;
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('page-resource'));
      return {
        live: metrics.live,
        pages: metrics.pages,
        resizeListeners: metrics.globalEvents - beforeResize,
        pageListeners: metrics.pageEvents - beforePage,
        connectedElements: document.querySelectorAll('*').length,
      };
    });
  }

  async function collect(label: string, disconnection: Disconnection) {
    // A target is sampled only inside the page. Each evaluation returns
    // primitive values; event-loop turns end WeakRef's keep-alive window.
    for (let i = 0; i < 5; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
    }
    const weak = await page.evaluate(() => {
      const state = (window as unknown as { __weakRetainerProbe: WeakProbe }).__weakRetainerProbe;
      const sets: Record<string, { rootAlive: boolean; descendantsAlive: number; descendantsObserved: number }> = {};
      for (const [name, refs] of Object.entries(state.sets)) {
        let descendantsAlive = 0;
        for (const ref of refs.descendants) if (ref.deref() !== undefined) descendantsAlive++;
        sets[name] = { rootAlive: refs.root.deref() !== undefined, descendantsAlive, descendantsObserved: refs.descendants.length };
      }
      return { sets, controlAlive: state.control?.deref() !== undefined };
    });
    return { label, disconnection, weak, ownership: await ownership() };
  }

  // Warm the route and mount paths before creating any measured WeakRefs.
  for (let i = 0; i < 3; i++) {
    await routeSweep();
    await page.evaluate(() => window.fixture.dispose());
    await page.evaluate(() => window.fixture.remount());
    await settle('a');
  }
  await page.evaluate(() => {
    const state: WeakProbe = { sets: {} };
    const control = document.createElement('div');
    document.body.append(control);
    state.control = new WeakRef(control);
    control.remove();
    Object.assign(window, { __weakRetainerProbe: state });
  });
  const baselineOwnership = await ownership();

  const firstCaptured = await capture('first');
  const firstDisconnection = await disposeCheckAndRemount('first');
  const first = await collect('first-disposal', firstDisconnection);

  let lateCaptured = { targetFound: false, hasDataYv: false, descendantsCaptured: 0 };
  let lateDisconnection: Disconnection = { rootAvailable: false, rootIsConnected: null, descendants: [] };
  for (let i = 1; i <= 30; i++) {
    await routeSweep();
    if (i === 30) {
      lateCaptured = await capture('late');
      lateDisconnection = await disposeCheckAndRemount('late');
    } else {
      await page.evaluate(() => window.fixture.dispose());
      await page.evaluate(() => window.fixture.remount());
      await settle('a');
    }
  }
  const late = await collect('late-after-30-cycles', lateDisconnection);

  const evidence = {
    captured: { first: firstCaptured, late: lateCaptured },
    checkpoints: [first, late],
    expectedOwnership: baselineOwnership,
    limitations: 'WeakRef observations are primitive booleans/counts after five CDP forced-GC requests and asynchronous page turns. Browser GC timing remains nondeterministic; live targets show reachability at sampling time, while collected targets do not identify the lifecycle path that released them. The detached-node control calibrates collection behavior but is not a proof that every detached node should collect.',
  };
  console.log(`lifecycle weak-retainer evidence: ${JSON.stringify(evidence)}`);
  await testInfo.attach('lifecycle-weak-retainers.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });

  for (const checkpoint of [first, late]) {
    expect(checkpoint.disconnection.rootAvailable, `${checkpoint.label}: generated main target unavailable before disconnection check`).toBe(true);
    expect(checkpoint.disconnection.rootIsConnected, `${checkpoint.label}: generated main should be disconnected before remount`).toBe(false);
    for (const descendant of checkpoint.disconnection.descendants) {
      expect(descendant.available, `${checkpoint.label}: captured descendant unavailable before disconnection check`).toBe(true);
      expect(descendant.isConnected, `${checkpoint.label}: captured descendant should be disconnected before remount`).toBe(false);
    }
    expect(checkpoint.ownership).toEqual(baselineOwnership);
  }
  expect(errors).toEqual([]);
  await cdp.detach();
});
