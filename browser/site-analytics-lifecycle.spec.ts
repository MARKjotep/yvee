import { expect, test, type Page } from '@playwright/test';

type Event = { name: string; routePattern: string; pathname: string; previousRoute?: { routePattern: string; pathname: string }; source: string };
type AnalyticsWindow = Window & { fixture: {
  app: { history: { navigate(path: string): unknown; replace(path: string): unknown; back(): unknown; forward(): unknown }; loading: { value: boolean }; use(guard: (context: { url: { path: string } }) => unknown): unknown };
  metrics: { delayedLoaderDisposed: number; delayedLoaderReturned: number; readyCommits: number };
  analyticsEvents: Event[];
  analyticsGuardEvents: string[];
  routeErrors: string[];
  setAnalyticsMode(mode: 'ok' | 'throw' | 'reject'): void;
  configureAnalyticsRegions(): void;
  mountSameIdAnalyticsApps(): Promise<boolean>;
  navigateAnalyticsPair(which: 'first' | 'second', path: string): void;
  getAnalyticsPairEvents(): { first: Event[]; second: Event[] };
  disposeAnalyticsPair(): void;
} };

async function settle(page: Page, route: string) {
  await expect(page.locator('h1')).toHaveText(route);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.app.loading.value)).toBe(false);
}

async function events(page: Page): Promise<Event[]> {
  return page.evaluate(() => (window as AnalyticsWindow).fixture.analyticsEvents);
}

test('Analytics emits the committed hydration and navigation sequence only', async ({ page }) => {
  await page.goto('/a?boot=1');
  await settle(page, 'a');
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.metrics.readyCommits)).toBe(1);
  await expect.poll(async () => (await events(page)).length).toBe(1);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.use(({ url }) => {
    if (url.path === '/redirect-source') return { kind: 'redirect', to: '/redirect-target' };
    if (url.path === '/denied') {
      (window as AnalyticsWindow).fixture.analyticsGuardEvents.push(url.path);
      return { kind: 'stop' };
    }
  }));
  await page.evaluate(() => {
    const { app } = (window as AnalyticsWindow).fixture;
    app.history.navigate('/a?query=changed');
  });
  await expect(page).toHaveURL(/\/a\?query=changed$/);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.metrics.readyCommits)).toBe(2);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.app.loading.value)).toBe(false);
  await expect.poll(async () => (await events(page)).length).toBe(1);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/a?query=changed#fragment'));
  await expect(page).toHaveURL(/\/a\?query=changed#fragment$/);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.metrics.readyCommits)).toBe(2);
  await expect.poll(async () => (await events(page)).length).toBe(1);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/b'));
  await settle(page, 'b');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/redirect-source'));
  await settle(page, 'redirect-target');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/denied'));
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.analyticsGuardEvents.length)).toBe(1);
  await expect(page.locator('h1')).toHaveText('redirect-target');
  await expect(page).toHaveURL(/\/redirect-target$/);
  await expect.poll(async () => (await events(page)).length).toBe(3);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/badready'));
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.routeErrors.length)).toBe(1);
  await expect(page.locator('h1')).toHaveText('redirect-target');
  await expect(page).toHaveURL(/\/redirect-target$/);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/redirect-target?return=1'));
  await expect(page).toHaveURL(/\/redirect-target\?return=1$/);
  await settle(page, 'redirect-target');
  await expect.poll(async () => (await events(page)).length).toBe(3);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/a'));
  await settle(page, 'a');

  await expect.poll(async () => (await events(page)).length).toBe(4);
  expect((await events(page)).map(({ routePattern, previousRoute, source }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern, source }))).toEqual([
    { route: '/:name', previousRoute: undefined, source: 'mount' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
  ]);
});

test('Analytics reports initial hydration and queued boot replay in commit order', async ({ page }) => {
  let releaseReady!: () => void;
  let readyStarted!: () => void;
  const readyGate = new Promise<void>(resolve => { releaseReady = resolve; });
  const started = new Promise<void>(resolve => { readyStarted = resolve; });
  await page.route('**/ready-gate', async route => {
    readyStarted();
    await readyGate;
    await route.fulfill({ body: 'boot ready' });
  });
  const navigation = page.goto('/slowready');
  try {
    await started;
    await expect.poll(() => page.evaluate(() => Boolean((window as AnalyticsWindow).fixture?.app))).toBe(true);
    await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/b'));
  } finally {
    releaseReady();
  }
  await navigation;
  await settle(page, 'b');
  await expect.poll(async () => (await events(page)).length).toBe(2);
  expect((await events(page)).map(({ routePattern, previousRoute, source }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern, source }))).toEqual([
    { route: '/:name', previousRoute: undefined, source: 'mount' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
  ]);
});

test('Analytics callback throws and rejections stay outside route commits', async ({ page }) => {
  await page.goto('/a');
  await settle(page, 'a');
  await expect.poll(async () => (await events(page)).length).toBe(1);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.setAnalyticsMode('throw'));
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/b'));
  await settle(page, 'b');
  await expect.poll(async () => (await events(page)).length).toBe(2);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.setAnalyticsMode('reject'));
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/c'));
  await settle(page, 'c');
  await expect.poll(async () => (await events(page)).length).toBe(3);
  expect((await events(page)).map(event => event.routePattern)).toEqual(['/:name', '/:name', '/:name']);
});

test('Analytics groups distinct article slugs by their declared route pattern', async ({ page }) => {
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/articles/first-post'));
  await settle(page, 'first-post');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/articles/second-post'));
  await settle(page, 'second-post');

  const received = await events(page);
  expect(received.map(({ routePattern, previousRoute }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern }))).toEqual([
    { route: '/:name', previousRoute: undefined },
    { route: '/articles/:slug', previousRoute: '/:name' },
    { route: '/articles/:slug', previousRoute: '/articles/:slug' },
  ]);
  expect(received.slice(1).map(event => event.pathname)).toEqual(['/articles/first-post', '/articles/second-post']);
  expect(received[2]?.previousRoute).toEqual({ routePattern: '/articles/:slug', pathname: '/articles/first-post' });
});

test('Analytics records replace and browser history commits exactly once', async ({ page }) => {
  await page.goto('/a?entry=initial');
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/b?entry=pushed'));
  await settle(page, 'b');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.replace('/c?entry=replaced'));
  await settle(page, 'c');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.back());
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.forward());
  await settle(page, 'c');

  expect((await events(page)).map(({ routePattern, previousRoute, source }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern, source }))).toEqual([
    { route: '/:name', previousRoute: undefined, source: 'mount' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
    { route: '/:name', previousRoute: '/:name', source: 'history' },
    { route: '/:name', previousRoute: '/:name', source: 'history' },
  ]);
});

test('Analytics omits a canceled route and region-only query commits', async ({ page }) => {
  let releaseSlow!: () => void;
  let slowStarted!: () => void;
  const slowGate = new Promise<void>(resolve => { releaseSlow = resolve; });
  const started = new Promise<void>(resolve => { slowStarted = resolve; });
  await page.route('**/gate', async route => {
    slowStarted();
    await slowGate;
    await route.fulfill({ body: 'late route response' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/slow'));
  await started;
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/b'));
  await settle(page, 'b');
  releaseSlow();
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.metrics.delayedLoaderDisposed)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.metrics.delayedLoaderReturned)).toBe(1);
  await expect.poll(async () => (await events(page)).length).toBe(2);
  expect((await events(page)).map(event => event.routePattern)).toEqual(['/:name', '/:name']);
});

test('Analytics suppresses page views after a committed region-only swap', async ({ page }) => {
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.configureAnalyticsRegions());
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/regions?tab=left'));
  await expect(page.getByText('left region', { exact: true })).toBeVisible();
  await expect.poll(async () => (await events(page)).length).toBe(2);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.app.history.navigate('/regions?tab=right'));
  await expect(page).toHaveURL(/\/regions\?tab=right$/);
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.app.loading.value)).toBe(false);
  await expect(page.getByText('right region', { exact: true })).toBeVisible();
  expect((await events(page)).map(({ routePattern, previousRoute }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern }))).toEqual([
    { route: '/:name', previousRoute: undefined },
    { route: '/:name', previousRoute: '/:name' },
  ]);
});

test('same-ID app mounts keep Analytics callbacks and navigation state independent', async ({ page }) => {
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => (window as AnalyticsWindow).fixture.mountSameIdAnalyticsApps());
  await expect(page.locator('#analytics-instance-one h1')).toHaveText('a');
  await expect(page.locator('#analytics-instance-two h1')).toHaveText('a');
  await expect.poll(() => page.evaluate(() => {
    const pair = (window as AnalyticsWindow).fixture.getAnalyticsPairEvents();
    return pair.first.length + pair.second.length;
  })).toBe(2);

  await page.evaluate(() => (window as AnalyticsWindow).fixture.navigateAnalyticsPair('first', '/b'));
  await expect(page.locator('#analytics-instance-one h1')).toHaveText('b');
  await expect(page.locator('#analytics-instance-two h1')).toHaveText('a');
  await expect.poll(() => page.evaluate(() => (window as AnalyticsWindow).fixture.getAnalyticsPairEvents().first.length)).toBe(2);

  const pair = await page.evaluate(() => (window as AnalyticsWindow).fixture.getAnalyticsPairEvents());
  expect(pair.first.map(({ routePattern, previousRoute, source }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern, source }))).toEqual([
    { route: '/:name', previousRoute: undefined, source: 'mount' },
    { route: '/:name', previousRoute: '/:name', source: 'navigation' },
  ]);
  expect(pair.second.map(({ routePattern, previousRoute, source }) => ({ route: routePattern, previousRoute: previousRoute?.routePattern, source }))).toEqual([
    { route: '/:name', previousRoute: undefined, source: 'mount' },
  ]);
  await page.evaluate(() => (window as AnalyticsWindow).fixture.disposeAnalyticsPair());
});
