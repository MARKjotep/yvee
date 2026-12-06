import { test, expect } from '@playwright/test';

test('history restores route focus, announcement, metadata and scroll around a superseded async route', async ({ page }) => {
  let releaseGate!: () => void;
  const gate = new Promise<void>(resolve => { releaseGate = resolve; });
  await page.route('**/gate', async route => {
    await gate;
    try { await route.fulfill({ status: 200, body: 'released' }); } catch { /* The superseded request may already be aborted. */ }
  });

  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const appId = await page.evaluate(() => window.fixture.app.id);
  const status = page.locator(`[data-yvee-route-status=${JSON.stringify(appId)}]`);

  await page.evaluate(() => window.scrollTo(0, 540));
  await page.evaluate(() => window.fixture.app.history.navigate('/b?history=restore'));
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page.locator('h1')).toBeFocused();
  await expect(page).toHaveTitle('Route b');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'b');
  await expect(status).toHaveText('Route b');

  await page.evaluate(() => window.scrollTo(0, 760));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(700);

  const entryCount = await page.evaluate(() => history.length);
  await page.evaluate(() => window.fixture.app.history.navigate('/slow?history=pending'));
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(true);
  await expect(page).toHaveURL(/\/b\?history=restore$/);
  expect(await page.evaluate(() => history.length)).toBe(entryCount);
  await expect(status).toHaveText('Route b');
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page.locator('h1')).toBeFocused();
  await expect(status).not.toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page.locator('h1')).toBeFocused();
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'a');
  await expect(status).toHaveText('Route a');
  await expect(status).not.toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);

  // Let the abandoned load finish; it must not commit stale body or head state.
  releaseGate();
  await expect.poll(() => page.evaluate(() => window.fixture.metrics.delayedLoaderReturned)).toBe(1);
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  expect(await page.evaluate(() => history.length)).toBe(entryCount);

  await page.goForward();
  await expect(page).toHaveURL(/\/b\?history=restore$/);
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page).toHaveTitle('Route b');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'b');
  await expect(status).toHaveText('Route b');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(700);

  await page.evaluate(() => window.fixture.app.history.navigate('/slow?history=pending'));
  await expect(page).toHaveURL(/\/slow\?history=pending$/);
  await expect(page.locator('h1')).toHaveText('slow');
  await expect(page.locator('h1')).toBeFocused();
  await expect(page).toHaveTitle('Route slow');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'slow');
  await expect(status).toHaveText('Route slow');
  await expect(status).not.toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/b\?history=restore$/);
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page.locator('h1')).toBeFocused();
  await expect(page).toHaveTitle('Route b');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'b');
  await expect(status).toHaveText('Route b');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(700);
});

test('malformed encoded hash commits and same-page fragment scrolling does not imply route focus', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => {
    const errors: string[] = [];
    (window as Window & { routeErrors?: string[] }).routeErrors = errors;
    window.fixture.app.onError = error => errors.push(String(error));
  });
  const appId = await page.evaluate(() => window.fixture.app.id);
  const status = page.locator(`[data-yvee-route-status=${JSON.stringify(appId)}]`);

  await page.evaluate(() => window.fixture.app.history.navigate('/c#%E0%A4%A'));
  await expect(page).toHaveURL(/\/c#%E0%A4%A$/);
  await expect(page.locator('h1')).toHaveText('c');
  await expect(page.locator('h1')).toBeFocused();
  await expect(page).toHaveTitle('Route c');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'c');
  await expect(status).toHaveText('Route c');
  expect(pageErrors).toEqual([]);
  expect(await page.evaluate(() => (window as Window & { routeErrors?: string[] }).routeErrors)).toEqual([]);

  await page.evaluate(() => window.fixture.app.history.navigate('/c#fixture-anchor'));
  await expect(page).toHaveURL(/\/c#fixture-anchor$/);
  await expect(page.locator('#fixture-anchor')).toBeInViewport();
  // Same-page hash scrolling uses the browser anchor path; route commits own focus.
  await expect(page.locator('#fixture-anchor')).not.toBeFocused();
  expect(pageErrors).toEqual([]);
});
