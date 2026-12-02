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
      metrics: { pages: number };
    };
  }
}

async function ready(page: Page) {
  await page.goto('/a?history-disabled');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1').first()).toHaveText('a', { timeout: 12_000 });
  await expect(page).toHaveTitle('Route a');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
}

test('history-disabled apps render routes without writing browser history or handling popstate', async ({ page }) => {
  await ready(page);

  const initialHistory = await page.evaluate(() => ({
    url: location.href,
    length: history.length,
    state: history.state,
  }));

  await page.evaluate(() => window.fixture.app.history.navigate('/b?entry=disabled'));
  await expect(page.locator('h1').first()).toHaveText('b', { timeout: 12_000 });
  await expect(page).toHaveTitle('Route b');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  expect(await page.evaluate(() => ({
    url: location.href,
    length: history.length,
    state: history.state,
  }))).toEqual(initialHistory);

  const pagesBeforePopstate = await page.evaluate(() => window.fixture.metrics.pages);
  await page.evaluate(() => {
    // Model another browser history entry and its native event. The app must
    // leave the rendered /b route alone because history support is disabled.
    history.pushState({ native: true }, '', '/c?entry=native');
    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  });

  await expect(page.locator('h1').first()).toHaveText('b');
  await expect(page).toHaveTitle('Route b');
  expect(await page.evaluate(() => window.fixture.metrics.pages)).toBe(pagesBeforePopstate);
  await expect(page).toHaveURL(/\/c\?entry=native$/);
});
