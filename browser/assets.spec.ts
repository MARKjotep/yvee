import { expect, test } from '@playwright/test';

const fixtureBaseURL = `http://127.0.0.1:${process.env.YVEE_FIXTURE_PORT ?? 3851}`;

test('two-route stylesheet evidence retains one explicit shared sheet and stages route CSS', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/style/')) requests.push(new URL(request.url()).pathname);
  });
  await page.route('**/style/shared.css', route => route.fulfill({
    contentType: 'text/css', body: ':root { --asset-shared: loaded; }',
  }));

  await page.goto('/a');
  await expect(page.locator('link[rel=stylesheet]')).toHaveAttribute('href', '/style/a.css');
  await page.evaluate(() => {
    const shared = document.createElement('link');
    shared.rel = 'stylesheet';
    shared.href = '/style/shared.css';
    shared.dataset.assetEvidence = 'shared';
    document.head.append(shared);
  });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--asset-shared').trim())).toBe('loaded');

  await page.evaluate(() => (window as unknown as { fixture: { app: { history: { navigate(path: string): Promise<unknown> } } } }).fixture.app.history.navigate('/b'));
  await expect(page.locator('link[rel=stylesheet][data-asset-evidence=shared]')).toHaveCount(1);
  await expect(page.locator('link[rel=stylesheet]:not([data-asset-evidence])')).toHaveAttribute('href', '/style/b.css');
  expect(requests.filter(path => path === '/style/shared.css')).toHaveLength(1);
  expect(requests).toContain('/style/a.css');
  expect(requests).toContain('/style/b.css');
});

test('built entry and dynamic chunks load under root, nested and CDN prefixes; missing deployment assets fail', async ({ page }) => {
  const seen: string[] = [];
  const failureResponses: number[] = [];
  page.on('request', request => seen.push(request.url()));
  page.on('response', response => {
    if (response.url().includes('/chunks/stale.js') || response.url().includes('/assets/missing.css')) {
      failureResponses.push(response.status());
    }
  });
  await page.goto('/a');
  await page.route('https://cdn.example.test/generated/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const response = await route.fetch({ url: `${fixtureBaseURL}${path}` });
    await route.fulfill({ response });
  });
  await page.route('**/chunks/stale.js', route => route.fulfill({ status: 404, body: 'stale chunk' }));
  await page.route('**/assets/missing.css', route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing css' }));

  const manifest = await page.request.get('/generated/manifest.json').then(response => response.json()) as {
    routeA: { js: string; css: string }; routeB: { js: string; css: string };
  };
  await page.addStyleTag({ url: `/generated/${manifest.routeA.css}` });
  await page.addStyleTag({ url: `/nested/generated/${manifest.routeB.css}` });
  await page.evaluate(async () => {
    const rootEntry = '/generated/route-a.js';
    const nestedEntry = '/nested/generated/route-b.js';
    const cdnEntry = 'https://cdn.example.test/generated/route-a.js';
    const routeA = await import(rootEntry);
    const routeALazy = await routeA.load();
    const routeB = await import(nestedEntry);
    const routeBLazy = await routeB.load();
    const cdnRoute = await import(cdnEntry);
    const cdnLazy = await cdnRoute.load();
    Object.assign(window, { builtAssetResults: [routeA.route, routeALazy.loaded, routeB.route, routeBLazy.loaded, cdnRoute.route, cdnLazy.loaded] });

    const staleScript = new Promise(resolve => {
      const element = document.createElement('script'); element.src = '/chunks/stale.js';
      element.onload = () => resolve(false); element.onerror = () => resolve(true); document.head.append(element);
    });
    const missingStyle = new Promise(resolve => {
      const element = document.createElement('link'); element.rel = 'stylesheet'; element.href = '/assets/missing.css';
      element.onload = () => resolve(false); element.onerror = () => resolve(true); document.head.append(element);
    });
    const staleFailed = await staleScript;
    const stylesheetFailed = await missingStyle;
    Object.assign(window, { assetFailureResults: { staleFailed, stylesheetFailed } });
  });
  expect(await page.evaluate(() => (window as unknown as { builtAssetResults: string[] }).builtAssetResults)).toEqual(['a', 'lazy-a', 'b', 'lazy-b', 'a', 'lazy-a']);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--asset-shared').trim())).toBe('loaded');
  expect(seen).toContain(`${fixtureBaseURL}/generated/route-a.js`);
  expect(seen.some(url => url.startsWith(`${fixtureBaseURL}/generated/chunk-`))).toBe(true);
  expect(seen).toContain(`${fixtureBaseURL}/nested/generated/route-b.js`);
  expect(seen.some(url => url.startsWith(`${fixtureBaseURL}/nested/generated/chunk-`))).toBe(true);
  expect(seen).toContain('https://cdn.example.test/generated/route-a.js');
  expect(seen.some(url => url.startsWith('https://cdn.example.test/generated/chunk-'))).toBe(true);
  expect(seen).toContain(`${fixtureBaseURL}/chunks/stale.js`);
  expect(seen).toContain(`${fixtureBaseURL}/assets/missing.css`);
  expect(failureResponses).toEqual([404, 404]);
  expect(await page.evaluate(() => (window as unknown as { assetFailureResults: { staleFailed: boolean; stylesheetFailed: boolean } }).assetFailureResults)).toEqual({ staleFailed: true, stylesheetFailed: true });
});

declare global {
  interface Window {
    builtAssetResults?: string[];
    assetFailureResults?: { staleFailed: boolean; stylesheetFailed: boolean };
  }
}
