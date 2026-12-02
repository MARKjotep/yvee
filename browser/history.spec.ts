import { test, expect, type Page } from '@playwright/test';

declare global {
  interface Window {
    fixture: {
      app: {
        history: {
          navigate(path: string): void;
          replace(path: string): void;
        };
        loading: { value: boolean };
      };
      metrics: { clicks: number; pages: number };
      dispose(): void;
      remount(): Promise<void>;
    };
  }
}

async function ready(page: Page, path = '/a') {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

async function settled(page: Page, name: string) {
  await expect(page.locator('h1').first()).toHaveText(name, { timeout: 12_000 });
  await expect(page).toHaveTitle(`Route ${name}`);
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
}

test('push adds a history entry and replace updates that entry', async ({ page }) => {
  await ready(page, '/a?entry=initial');

  await page.evaluate(() => window.fixture.app.history.navigate('/b?entry=pushed'));
  await settled(page, 'b');
  await expect(page).toHaveURL(/\/b\?entry=pushed$/);

  await page.evaluate(() => window.fixture.app.history.replace('/c?entry=replaced'));
  await settled(page, 'c');
  await expect(page).toHaveURL(/\/c\?entry=replaced$/);

  // The replace should have overwritten the pushed /b entry, leaving /a behind it.
  await page.goBack();
  await settled(page, 'a');
  await expect(page).toHaveURL(/\/a\?entry=initial$/);

  await page.goForward();
  await settled(page, 'c');
  await expect(page).toHaveURL(/\/c\?entry=replaced$/);
});

test('a deep route renders after a direct reload', async ({ page }) => {
  await ready(page, '/b?deep=reload#fixture-anchor');
  await settled(page, 'b');
  await expect(page).toHaveURL(/\/b\?deep=reload#fixture-anchor$/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await settled(page, 'b');
  await expect(page).toHaveURL(/\/b\?deep=reload#fixture-anchor$/);
  await expect(page.locator('#fixture-anchor')).toBeVisible();
});

test('Back and Forward still navigate once after repeated app mounts', async ({ page }) => {
  await ready(page, '/a?mounts=initial');

  for (let index = 0; index < 3; index++) {
    await page.evaluate(() => window.fixture.dispose());
    await expect(page.locator('[data-yv]')).toHaveCount(0);
    await page.evaluate(() => window.fixture.remount());
    await expect(page.locator('[data-yv]')).not.toHaveCount(0);
  }

  await page.evaluate(() => window.fixture.app.history.navigate('/b?mounts=after'));
  await settled(page, 'b');
  await expect(page).toHaveURL(/\/b\?mounts=after$/);
  await expect.poll(() => page.evaluate(() => window.fixture.metrics.pages)).toBe(1);

  await page.goBack();
  await settled(page, 'a');
  await expect(page).toHaveURL(/\/a\?mounts=initial$/);
  await expect.poll(() => page.evaluate(() => window.fixture.metrics.pages)).toBe(1);

  await page.goForward();
  await settled(page, 'b');
  await expect(page).toHaveURL(/\/b\?mounts=after$/);
  await expect.poll(() => page.evaluate(() => window.fixture.metrics.pages)).toBe(1);

  await page.getByRole('button').click();
  await expect(page.getByRole('button')).toHaveText('1');
  expect(await page.evaluate(() => window.fixture.metrics.clicks)).toBe(1);
});
