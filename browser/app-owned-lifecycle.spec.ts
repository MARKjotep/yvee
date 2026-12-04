import { expect, test, type Page } from '@playwright/test';

interface FixtureWindow {
  fixture: {
    app: { history: { navigate(path: string): void } };
    metrics: { appDeadlineExpired: number; appDeadlineAborted: boolean };
  };
  __staleDeadlineStylesheetRemoved?: Promise<void>;
}

const fixtureWindow = (page: Page) => page as Page & { fixtureErrors: string[] };

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  Object.assign(page, { fixtureErrors: errors });
});

test.afterEach(async ({ page }) => {
  expect(fixtureWindow(page).fixtureErrors).toEqual([]);
});

test('hydrates an app-owned preference after matching the server default', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('preferences', JSON.stringify({ theme: 'dark' }));
  });

  const response = await page.goto('/preferences');
  expect(response?.status()).toBe(200);
  expect(await response!.text()).toMatch(/<p\b[^>]*>light<\/p>/);

  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('[data-theme]')).toHaveText('dark');
});

test('an app-owned route deadline settles a cooperative pending fetch', async ({ page }) => {
  let releaseGate!: () => void;
  const gate = new Promise<void>(resolve => { releaseGate = resolve; });
  await page.route('**/deadline-gate', async route => {
    await gate;
    try { await route.fulfill({ body: 'late response' }); } catch { /* The deadline abort may cancel this request. */ }
  });

  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/app-deadline?deadline=500'));
  try {
    await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.metrics.appDeadlineExpired)).toBe(1);
    await expect(page.getByRole('alert')).toHaveText('This page could not be loaded.');
    await expect(page).toHaveURL(/\/app-deadline\?deadline=500$/);
  } finally {
    releaseGate();
  }
});

test('a composed app deadline signal is superseded without stale route or stylesheet ownership', async ({ page }) => {
  let releaseStylesheet!: () => void;
  let stylesheetStarted!: () => void;
  let stylesheetFinished!: () => void;
  const stylesheetGate = new Promise<void>(resolve => { releaseStylesheet = resolve; });
  const stylesheetRequest = new Promise<void>(resolve => { stylesheetStarted = resolve; });
  const stylesheetCompletion = new Promise<void>(resolve => { stylesheetFinished = resolve; });

  await page.route('**/deadline-gate', route => route.fulfill({ body: 'ready' }));
  await page.route('**/style/app-deadline.css', async route => {
    stylesheetStarted();
    try {
      await stylesheetGate;
      await route.fulfill({ contentType: 'text/css', body: 'body { --app-deadline-route: staged; }' });
    } catch {
      // Superseding the route may cancel the browser's pending stylesheet request.
    } finally {
      stylesheetFinished();
    }
  });

  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { (window as unknown as FixtureWindow).fixture.metrics.appDeadlineAborted = false; });
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/app-deadline?deadline=10000'));
  await stylesheetRequest;

  // The router updates the address bar when navigation starts; body and head
  // ownership stay with A until the incoming stylesheet is ready to commit.
  await expect(page.locator('h1').first()).toHaveText('a');
  await expect(page).toHaveURL(/\/app-deadline\?deadline=10000$/);
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveCount(2);
  await expect(page.locator('meta[name="description"]').first()).toHaveAttribute('content', 'a');
  await expect(page.locator('meta[name="description"]').last()).toHaveAttribute('content', 'app-deadline');
  await expect(page.locator('link[rel="stylesheet"][href="/style/a.css"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"][href="/style/app-deadline.css"]')).toHaveCount(1);

  await page.evaluate(() => {
    const fixtureWindow = window as unknown as FixtureWindow;
    const staleLink = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="/style/app-deadline.css"]');
    if (!staleLink) throw new Error('The app-deadline stylesheet was not staged.');
    fixtureWindow.__staleDeadlineStylesheetRemoved = new Promise<void>(resolve => {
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
  await page.evaluate(() => (window as unknown as FixtureWindow).__staleDeadlineStylesheetRemoved);
  releaseStylesheet();
  await stylesheetCompletion;
  await expect(page.locator('h1').first()).toHaveText('c');
  await expect(page).toHaveURL(/\/c$/);
  await expect(page).toHaveTitle('Route c');
  await expect(page.locator('meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).fixture.metrics.appDeadlineAborted)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).fixture.metrics.appDeadlineExpired)).toBe(0);

  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/c.css');
  await expect(page.locator('link[rel="stylesheet"][href="/style/app-deadline.css"]')).toHaveCount(0);
  await expect(page.locator('h1').first()).toHaveText('c');
});
