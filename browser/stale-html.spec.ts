import { expect, test } from '@playwright/test';

test('post-cutover HTML completes from its retained old route entry and chunk', async ({ page }) => {
  const routeEntryPath = '/generated/route-a.js';

  // Capture the fixture's old route entry before the simulated deployment cutover.
  const oldEntryResponse = await page.request.get(routeEntryPath);
  expect(oldEntryResponse.ok()).toBeTruthy();
  const oldEntrySource = await oldEntryResponse.text();
  const oldImports = [...oldEntrySource.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)];
  expect(oldImports).toHaveLength(1);
  const oldChunkURL = new URL(oldImports[0]![1]!, oldEntryResponse.url());

  // These bytes represent a cached document requested after cutover. Its module
  // script still names the old route entry, and the entry still names its old chunk.
  const cachedOldHTML = `<!doctype html><html><head><title>Cached old document</title></head><body>
    <main id="route-status" aria-live="polite">Loading</main>
    <script type="module">
      const entry = await import(${JSON.stringify(routeEntryPath)});
      const chunk = await entry.load();
      document.querySelector('#route-status').textContent = chunk.loaded;
    </script>
  </body></html>`;
  let htmlServedAfterCutover = false;
  let oldEntryServedAfterCutover = false;
  await page.route('**/stale-document', async route => {
    htmlServedAfterCutover = true;
    await route.fulfill({ status: 200, contentType: 'text/html', body: cachedOldHTML });
  });
  await page.route(url => url.pathname === routeEntryPath, async route => {
    oldEntryServedAfterCutover = true;
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: oldEntrySource });
  });

  const oldChunkResponses: Array<{ url: string; status: number }> = [];
  page.on('response', response => {
    if (response.url() === oldChunkURL.href) {
      oldChunkResponses.push({ url: response.url(), status: response.status() });
    }
  });

  await page.goto('/stale-document');
  await expect(page.locator('#route-status')).toHaveText('lazy-a');

  expect(htmlServedAfterCutover).toBe(true);
  expect(oldEntryServedAfterCutover).toBe(true);
  await expect.poll(() => oldChunkResponses.length).toBe(1);
  expect(oldChunkResponses).toEqual([{ url: oldChunkURL.href, status: 200 }]);
});
