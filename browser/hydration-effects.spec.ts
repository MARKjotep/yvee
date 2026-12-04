import { test, expect } from '@playwright/test';

type HydrationMetrics = { clicks: number; hydrationReady: number };

test('matching SSR adoption runs the browser fetch, ready effect and click handler once', async ({ page }, testInfo) => {
  let releaseClient!: () => void;
  const clientBlocked = new Promise<void>(resolve => { releaseClient = resolve; });
  let announceClientRequest!: () => void;
  const clientRequested = new Promise<void>(resolve => { announceClientRequest = resolve; });
  await page.route('**/client.js', async route => {
    announceClientRequest();
    await clientBlocked;
    await route.continue();
  });

  const key = `hydration-effects-${testInfo.project.name}`;
  const navigation = page.goto(`/hydration-effects?case=${encodeURIComponent(key)}`);
  await clientRequested;
  const serverButton = await page.locator('button').elementHandle();
  expect(serverButton).not.toBeNull();
  releaseClient();
  await navigation;
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  expect(await serverButton!.evaluate(node => node === document.querySelector('button'))).toBe(true);
  const metrics = () => page.evaluate(() => {
    const current = (window as Window & { fixture: { metrics: HydrationMetrics } }).fixture.metrics;
    return { clicks: current.clicks, hydrationReady: current.hydrationReady };
  });
  const fetchCount = () => page.evaluate(async key => {
    const response = await fetch(`/hydration-effects-count?case=${encodeURIComponent(key)}`);
    return (await response.json() as { count: number }).count;
  }, key);
  expect(await fetchCount()).toBe(1);
  expect(await metrics()).toEqual({ clicks: 0, hydrationReady: 1 });

  await page.getByRole('button').click();
  await expect(page.getByRole('button')).toHaveText('1');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await fetchCount()).toBe(1);
  expect(await metrics()).toEqual({ clicks: 1, hydrationReady: 1 });
});
