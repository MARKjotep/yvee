import { test, expect, type Page, type Request } from '@playwright/test';

interface FixtureWindow {
  fixture: {
    app: {
      history: { navigate(path: string): void };
      loading: { value: boolean };
      use(guard: (context: { url: { path: string } }) => unknown): unknown;
      onError?: (error: unknown, url: { path: string }) => void;
    };
    metrics: { delayedLoaderDisposed: number; delayedLoaderReturned: number };
  };
  __staleBHeadCleanup?: Promise<void>;
  __guardErrors?: Array<{ message: string; path: string }>;
  __rejectStaleGuard?: () => void;
}

async function ready(page: Page) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1').first()).toHaveText('a');
}

async function settled(page: Page, name: string) {
  await expect(page.locator('h1').first()).toHaveText(name, { timeout: 12_000 });
  await expect(page).toHaveTitle(`Route ${name}`);
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.loading.value)).toBe(false);
}

test('A to B to C leaves the newest valid route as the sole body, head and URL owner', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/gate', async route => {
    started();
    await blocked;
    await route.fulfill({ body: 'ok' });
  });

  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/slow'));
  await waiting;
  await page.evaluate(() => {
    (window as unknown as FixtureWindow).fixture.app.history.navigate('/b?tab=one');
    (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=two#fixture-anchor');
  });
  await settled(page, 'c');
  release();
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.metrics.delayedLoaderReturned)).toBe(1);
  // Fetch return resumes FixturePage.fetch; a frame boundary lets its caller
  // finish the post-fetch abort check and page cleanup before ownership checks.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
  await expect(page).toHaveTitle('Route c');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect(page.locator('h1').first()).toHaveText('c');
});

test('a stale stylesheet completion cannot replace the latest route metadata', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { started = resolve; });
  let fulfilled!: () => void;
  const routeFulfilled = new Promise<void>(resolve => { fulfilled = resolve; });
  let requestSettled!: () => void;
  const cssRequestSettled = new Promise<void>(resolve => { requestSettled = resolve; });
  const onRequestSettled = (request: Request) => {
    if (!request.url().endsWith('/style/b.css')) return;
    page.off('requestfinished', onRequestSettled);
    page.off('requestfailed', onRequestSettled);
    requestSettled();
  };
  page.on('requestfinished', onRequestSettled);
  page.on('requestfailed', onRequestSettled);
  await page.route('**/style/b.css', async route => {
    started();
    await blocked;
    try {
      await route.fulfill({ contentType: 'text/css', body: 'body { --stale-route: b; }' });
    } catch {
      // The runtime may cancel the network request when it removes the staged
      // stylesheet. The completion signal below still records resumed cleanup.
    } finally {
      fulfilled();
    }
  });

  await ready(page);
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
  await waiting;
  await page.evaluate(() => {
    const staleLink = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="/style/b.css"]');
    if (!staleLink) throw new Error('The staged B stylesheet link is missing.');
    const fixtureWindow = window as unknown as FixtureWindow;
    fixtureWindow.__staleBHeadCleanup = new Promise<void>(resolve => {
      const observer = new MutationObserver(() => {
        if (staleLink.isConnected) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(document.head, { childList: true, subtree: true });
      if (!staleLink.isConnected) {
        observer.disconnect();
        resolve();
      }
    });
  });
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c'));
  await settled(page, 'c');
  await page.evaluate(() => (window as unknown as FixtureWindow).__staleBHeadCleanup);
  release();
  // The B head cleanup has canceled its stylesheet wait and removed the staged
  // link. Then wait for the delayed network request to finish or be canceled
  // before checking that it did not regain ownership.
  await Promise.all([routeFulfilled, cssRequestSettled]);

  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page).toHaveURL(/\/c$/);
  await expect(page.locator('h1').first()).toHaveText('c');
  await expect(page).toHaveTitle('Route c');
});

test('a rejected stale route guard cannot replace or report over the newest route', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const errors: Array<{ message: string; path: string }> = [];
    let rejectGuard!: (error: Error) => void;
    const blocked = new Promise<void>((_, reject) => { rejectGuard = reject; });
    fixtureWindow.__guardErrors = errors;
    fixtureWindow.__rejectStaleGuard = () => rejectGuard(new Error('stale B guard failure'));
    fixtureWindow.fixture.app.onError = (error, url) => {
      errors.push({ message: error instanceof Error ? error.message : String(error), path: url.path });
    };
    fixtureWindow.fixture.app.use(async ({ url }) => {
      if (url.path === '/b') {
        window.dispatchEvent(new Event('fixture-b-guard-started'));
        try { await blocked; }
        finally { window.dispatchEvent(new Event('fixture-b-guard-settled')); }
      }
    });
  });
  const waitingB = page.evaluate(() => new Promise<void>(resolve => {
    window.addEventListener('fixture-b-guard-started', () => resolve(), { once: true });
  }));
  const guardFinished = page.evaluate(() => new Promise<void>(resolve => {
    window.addEventListener('fixture-b-guard-settled', () => resolve(), { once: true });
  }));
  try {
    await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
    await waitingB;
    await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/c?tab=two#fixture-anchor'));
    await settled(page, 'c');
    await page.evaluate(() => (window as unknown as FixtureWindow).__rejectStaleGuard?.());
    await guardFinished;
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

    await expect(page).toHaveURL(/\/c\?tab=two#fixture-anchor$/);
    await expect(page).toHaveTitle('Route c');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
    await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
    await expect(page.locator('h1').first()).toHaveText('c');
    expect(await page.evaluate(() => (window as unknown as FixtureWindow).__guardErrors)).toEqual([]);

  } finally {
    await page.evaluate(() => (window as unknown as FixtureWindow).__rejectStaleGuard?.());
  }
});

test('a cyclic guard redirect reports the bound and keeps the last committed route', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const errors: Array<{ message: string; path: string }> = [];
    fixtureWindow.__guardErrors = errors;
    fixtureWindow.fixture.app.onError = (error, url) => {
      errors.push({ message: error instanceof Error ? error.message : String(error), path: url.path });
    };
    fixtureWindow.fixture.app.use(({ url }) => {
      if (url.path === '/cycle-a') return { kind: 'redirect', to: '/cycle-b' };
      if (url.path === '/cycle-b') return { kind: 'redirect', to: '/cycle-a' };
    });
    fixtureWindow.fixture.app.history.navigate('/cycle-a');
  });

  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).__guardErrors)).toContainEqual({
    message: 'Yvee redirect limit exceeded.',
    path: '/cycle-a',
  });
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1').first()).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'a');
});

test('an absolute external guard destination resolves on the current origin', async ({ page }) => {
  await ready(page);
  const currentOrigin = new URL(page.url()).origin;
  await page.evaluate(() => {
    const app = (window as unknown as FixtureWindow).fixture.app;
    app.use(({ url }) => url.path === '/external-redirect'
      ? { kind: 'redirect', to: 'https://example.com/external-target?from=guard#target' }
      : undefined);
    app.history.navigate('/external-redirect');
  });

  await expect(page).toHaveURL(url =>
    url.origin === currentOrigin && url.pathname === '/external-target' &&
    url.search === '?from=guard' && url.hash === '#target');
  await settled(page, 'external-target');
  await expect(page.locator('h1').first()).toHaveText('external-target');
});

