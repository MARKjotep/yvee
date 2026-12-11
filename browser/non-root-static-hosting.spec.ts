import { expectSSRModule } from "./fixture/ssr-module-evidence";
import { expect, test } from '@playwright/test';

test('static host fallback supports deep links and history under a non-root base', async ({ page }) => {
  const requests: string[] = [];
  const assetStatuses: number[] = [];
  const fixtureOrigin = `http://127.0.0.1:${process.env.YVEE_FIXTURE_PORT ?? 3851}`;
  page.on('request', request => {
    if (new URL(request.url()).origin === fixtureOrigin) {
      requests.push(new URL(request.url()).pathname);
    }
  });
  page.on('response', response => {
    const pathname = new URL(response.url()).pathname;
    if (pathname === '/portal/client.js' || pathname.startsWith('/portal/style/')) assetStatuses.push(response.status());
  });

  const direct = await page.goto('/portal/b?entry=deep#fixture-anchor');
  await expectSSRModule(page, direct, '/portal/client.js');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page).toHaveURL(/\/portal\/b\?entry=deep#fixture-anchor$/);
  expect(requests.filter(path => path === '/portal/client.js')).toHaveLength(1);
  await expect(page.locator('link[rel="stylesheet"][href="/portal/style/b.css"]')).toHaveCount(1);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page).toHaveURL(/\/portal\/b\?entry=deep#fixture-anchor$/);

  await page.getByRole('link', { name: 'Go C' }).click();
  await expect(page.locator('h1')).toHaveText('c');
  await expect(page).toHaveURL(/\/portal\/c$/);
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page).toHaveURL(/\/portal\/b\?entry=deep#fixture-anchor$/);
  await page.goForward();
  await expect(page.locator('h1')).toHaveText('c');
  await expect(page).toHaveURL(/\/portal\/c$/);

  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(path => path === '/portal' || path.startsWith('/portal/'))).toBe(true);
  expect(assetStatuses.length).toBeGreaterThan(0);
  expect(assetStatuses.every(status => status === 200)).toBe(true);
});
