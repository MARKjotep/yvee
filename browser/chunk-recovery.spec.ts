import { expect, test } from '@playwright/test';

interface FixtureWindow {
  fixture: {
    app: {
      history: { navigate(path: string): void };
      onError?: (error: unknown, url: { path: string }) => void;
    };
  };
  chunkRecoveryErrors: Array<{ message: string; path: string }>;
}

test('a rejected generated route chunk commits one 500 fallback without retrying', async ({ page }) => {
  const entryResponse = await page.request.get('/generated/route-a.js');
  expect(entryResponse.ok()).toBeTruthy();
  const entrySource = await entryResponse.text();
  const dynamicImports = [...entrySource.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)];
  expect(dynamicImports).toHaveLength(1);
  const lazyUrl = new URL(dynamicImports[0]![1]!, entryResponse.url()).href;

  const chunkRequests: string[] = [];
  const rejectedChunks: Array<{ url: string; status: number }> = [];
  page.on('request', request => {
    if (request.url() === lazyUrl) chunkRequests.push(request.url());
  });
  await page.route(url => url.href === lazyUrl, async route => {
    rejectedChunks.push({ url: route.request().url(), status: 404 });
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'stale generated chunk' });
  });

  await page.goto('/a');
  await page.evaluate(() => {
    const fixture = (window as unknown as FixtureWindow).fixture;
    (window as unknown as FixtureWindow).chunkRecoveryErrors = [];
    fixture.app.onError = (error, url) => {
      (window as unknown as FixtureWindow).chunkRecoveryErrors.push({
        message: error instanceof Error ? error.message : String(error),
        path: url.path,
      });
    };
  });
  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/chunk-recovery'));

  await expect(page).toHaveURL(/\/chunk-recovery$/);
  await expect(page.getByRole('alert')).toHaveText('This page could not be loaded.');
  await expect.poll(() => chunkRequests.length).toBe(1);
  expect(rejectedChunks).toEqual([{ url: lazyUrl, status: 404 }]);
  await expect.poll(() => page.evaluate(() => (window as unknown as FixtureWindow).chunkRecoveryErrors.length)).toBe(1);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).chunkRecoveryErrors[0]?.path)).toBe('/chunk-recovery');

  // Give the failed navigation time to settle; no background retry should appear.
  await page.waitForTimeout(100);
  expect(chunkRequests).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).chunkRecoveryErrors)).toHaveLength(1);

  await page.evaluate(() => (window as unknown as FixtureWindow).fixture.app.history.navigate('/b'));
  await expect(page.getByRole('heading', { name: 'b' })).toBeVisible();
  await expect(page).toHaveURL(/\/b$/);
  expect(chunkRequests).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).chunkRecoveryErrors)).toHaveLength(1);
});
