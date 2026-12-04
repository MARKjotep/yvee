import { expect, test } from '@playwright/test';

const cacheName = 'yvee-account-dashboard-shell-v1';
const shellPath = '/account-dashboard/';
const scriptPath = '/account-dashboard/assets/dashboard.7ac31f2b.js';
const stylePath = '/account-dashboard/assets/dashboard.7ac31f2b.css';

test('account dashboard keeps only its public shell available offline', async ({ context, page }) => {
  await page.goto(shellPath);
  await expect(page.getByRole('heading', { name: 'Account dashboard' })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/account-dashboard/');
    return Boolean(navigator.serviceWorker.controller && registration?.active);
  })).toBe(true);

  const onlineProfile = await page.evaluate(async () => {
    const response = await fetch('/account-dashboard/api/profile');
    return { status: response.status, body: await response.json() };
  });
  expect(onlineProfile).toEqual({ status: 200, body: { account: 'private-user', email: 'private@example.test' } });

  const cachedPaths = await page.evaluate(async name => {
    const cache = await caches.open(name);
    return (await cache.keys()).map(request => new URL(request.url).pathname).sort();
  }, cacheName);
  expect(cachedPaths).toEqual([scriptPath, stylePath, shellPath].sort());

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Account dashboard' })).toBeVisible();
  await expect(page.locator('#shell-proof')).toHaveCSS('color', 'rgb(12, 34, 56)');
  expect(await page.evaluate(() => (globalThis as typeof globalThis & { accountDashboardAsset?: string }).accountDashboardAsset))
    .toBe('public-dashboard-asset-v1');

  const offlineProfile = await page.evaluate(async () => {
    try {
      const response = await fetch('/account-dashboard/api/profile');
      return { status: response.status, body: await response.text() };
    } catch (error) {
      return { rejected: error instanceof TypeError };
    }
  });
  expect(offlineProfile).toEqual({ rejected: true });

  const finalCacheState = await page.evaluate(async name => {
    const cache = await caches.open(name);
    return (await cache.keys()).map(request => new URL(request.url).pathname).sort();
  }, cacheName);
  expect(finalCacheState).toEqual([scriptPath, stylePath, shellPath].sort());

  await context.setOffline(false);
  await page.evaluate(async () => {
    await Promise.all((await navigator.serviceWorker.getRegistrations())
      .filter(registration => new URL(registration.scope).pathname === '/account-dashboard/')
      .map(registration => registration.unregister()));
    await caches.delete('yvee-account-dashboard-shell-v1');
  });
});
