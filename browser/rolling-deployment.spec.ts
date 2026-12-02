import { expect, test } from '@playwright/test';

test('an open page completes a lazy route from its retained pre-cutover chunk', async ({ page }) => {
  const routeEntryPath = '/generated/route-a.js';
  const routeEntryResponse = await page.request.get(routeEntryPath);
  expect(routeEntryResponse.ok()).toBeTruthy();
  const oldEntrySource = await routeEntryResponse.text();
  const oldImports = [...oldEntrySource.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)];
  expect(oldImports).toHaveLength(1);
  const oldChunkURL = new URL(oldImports[0]![1]!, routeEntryResponse.url());

  await page.goto('/a');

  // Load the old route entry into this page's module map before deployment cutover.
  await page.evaluate(async (url) => { await import(url); }, routeEntryResponse.url());

  // The new deployment keeps the entry URL but points at a different content-addressed chunk.
  const newChunkPath = `${oldChunkURL.pathname}.after-cutover`;
  const newEntrySource = oldEntrySource.replace(oldImports[0]![1]!, newChunkPath);
  expect(newEntrySource).not.toBe(oldEntrySource);
  let simulatedNewEntryServed = false;
  await page.route(url => url.pathname === routeEntryPath, async route => {
    simulatedNewEntryServed = true;
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: newEntrySource });
  });

  // Confirm the origin now serves the simulated new entry after cutover.
  const cutoverSource = await page.evaluate(async (path) => {
    const response = await fetch(path, { cache: 'no-store' });
    return { status: response.status, source: await response.text() };
  }, routeEntryPath);
  expect(cutoverSource.status).toBe(200);
  expect(cutoverSource.source).toBe(newEntrySource);
  expect(simulatedNewEntryServed).toBe(true);

  const oldChunkResponses: Array<{ url: string; status: number }> = [];
  page.on('response', response => {
    if (response.url() === oldChunkURL.href) {
      oldChunkResponses.push({ url: response.url(), status: response.status() });
    }
  });
  await page.evaluate(() => (window as any).fixture.app.history.navigate('/chunk-recovery'));

  await expect(page).toHaveURL(/\/chunk-recovery$/);
  await expect(page.getByRole('heading', { name: 'chunk-recovery' })).toBeVisible();
  await expect.poll(() => oldChunkResponses.length).toBe(1);
  expect(oldChunkResponses).toEqual([{ url: oldChunkURL.href, status: 200 }]);
});
