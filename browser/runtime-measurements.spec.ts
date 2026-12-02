import { expect, test } from '@playwright/test';

type StartupProbe = {
  readyAt: number | null;
};

test('records bounded startup, route transition and hydration/remount timings', async ({ page, browserName }) => {
  const startup: Array<Record<string, number | string | null>> = [];
  const routes: number[] = [];
  const remounts: Array<{ disposeMs: number; remountMs: number }> = [];

  await page.addInitScript(() => {
    const probe: StartupProbe = { readyAt: null };
    Object.assign(window, { __runtimeMeasureProbe: probe });
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.ready === 'yes' && probe.readyAt === null) {
        probe.readyAt = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ready'] });
  });

  const takeStartup = async (url: string) => {
    const response = await page.goto(url, { waitUntil: 'load' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
    return page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      const script = performance.getEntriesByType('resource')
        .find(entry => new URL(entry.name).pathname === '/client.js') as PerformanceResourceTiming | undefined;
      const probe = (window as unknown as { __runtimeMeasureProbe: StartupProbe }).__runtimeMeasureProbe;
      return {
        navigationType: nav.type,
        responseEndMs: Number(nav.responseEnd.toFixed(3)),
        domContentLoadedMs: Number(nav.domContentLoadedEventEnd.toFixed(3)),
        loadEventMs: Number(nav.loadEventEnd.toFixed(3)),
        clientResourceMs: script ? Number(script.duration.toFixed(3)) : null,
        clientTransferBytes: script ? script.transferSize : null,
        readyAfterNavigationStartMs: Number((probe.readyAt ?? performance.now()).toFixed(3)),
        readyTimingSource: probe.readyAt === null ? 'post-load-observation' : 'mutation-observer',
      };
    });
  };

  // One warm-up navigation followed by three bounded same-context reload samples.
  await takeStartup('/a?runtime-measure=warmup');
  for (let index = 0; index < 3; index++) startup.push(await takeStartup(`/a?runtime-measure=startup-${index}`));

  // Time client-side route transitions from immediately before input through committed route content.
  for (const [from, to] of [['a', 'b'], ['b', 'c'], ['c', 'b']] as const) {
    await expect(page.locator('h1')).toHaveText(from);
    await page.evaluate(() => performance.mark('yv-route-start'));
    await page.getByRole('link', { name: to === 'b' ? 'Go B' : 'Go C' }).click();
    await expect(page.locator('h1')).toHaveText(to);
    routes.push(await page.evaluate(() => {
      performance.mark('yv-route-committed');
      return Number(performance.measure('yv-route-transition', 'yv-route-start', 'yv-route-committed').duration.toFixed(3));
    }));
  }

  // The fixture's app.render promise resolves after client rendering/readiness.
  for (let index = 0; index < 3; index++) {
    remounts.push(await page.evaluate(async () => {
      const fixture = (window as unknown as { fixture: { dispose(): void; remount(): Promise<void> } }).fixture;
      let start = performance.now();
      fixture.dispose();
      const disposeMs = performance.now() - start;
      start = performance.now();
      await fixture.remount();
      const remountMs = performance.now() - start;
      return { disposeMs: Number(disposeMs.toFixed(3)), remountMs: Number(remountMs.toFixed(3)) };
    }));
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  }

  console.log(JSON.stringify({
    kind: 'yvee-runtime-measurements', browserName, userAgent: await page.evaluate(() => navigator.userAgent),
    startupWarmup: 1, startupSamples: startup.length, startup,
    routeSamples: routes.length, routeTransitionMs: routes,
    remountSamples: remounts.length, disposeAndRemountMs: remounts,
    note: 'Navigation/resource timing includes browser/network costs; JavaScript parse and execution are not isolated. If the readiness observer missed the marker, its timestamp is a post-load upper bound.',
  }));
  expect(startup).toHaveLength(3);
  expect(startup.every(sample => typeof sample.readyAfterNavigationStartMs === 'number')).toBe(true);
  expect(routes).toHaveLength(3);
  expect(remounts).toHaveLength(3);
});
