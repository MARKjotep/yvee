import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    preloadRegionFixture(): Promise<void>;
  }
}

test('a region stylesheet preload fetches CSS without applying it, then serves activation', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/region-preload.css') requests.push(request.url());
  });
  await page.goto('/region-preload');
  await page.evaluate(() => window.preloadRegionFixture());

  expect(requests).toHaveLength(1);
  const hint = page.locator('link[rel="preload"][as="style"]');
  expect(await hint.count()).toBe(1);
  expect(new URL((await hint.getAttribute('href'))!, page.url()).pathname).toBe('/region-preload.css');
  expect(await page.locator('#preload-proof').evaluate(node => getComputedStyle(node).color)).not.toBe('rgb(1, 2, 3)');

  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = '/region-preload.css';
      stylesheet.addEventListener('load', () => resolve(), { once: true });
      stylesheet.addEventListener('error', () => reject(new Error('stylesheet activation failed')), { once: true });
      document.head.append(stylesheet);
    });
  });
  await expect.poll(() => page.locator('#preload-proof').evaluate(node => getComputedStyle(node).color)).toBe('rgb(1, 2, 3)');
  expect(requests).toHaveLength(1);
});

test('a failed stylesheet preload rejects and removes its failed hint', async ({ page }) => {
  let requests = 0;
  await page.route('**/region-preload.css', async route => {
    requests++;
    if (requests === 1) {
      await route.fulfill({ status: 503, contentType: 'text/css', body: 'unavailable' });
    } else {
      await route.fulfill({ status: 200, contentType: 'text/css', body: '#preload-proof { color: rgb(1, 2, 3); }' });
    }
  });
  await page.goto('/region-preload');
  const result = await page.evaluate(async () => {
    try { await window.preloadRegionFixture(); return undefined; }
    catch (error) { return error instanceof Error ? error.message : String(error); }
  });
  expect(result).toContain('Failed to preload styles');
  expect(requests).toBe(1);
  expect(await page.locator('link[rel="preload"][as="style"]').count()).toBe(0);
});
