import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    fixture: {
      app: {
        history: { navigate(path: string): unknown };
        loading: { value: boolean };
      };
      testUnconfiguredLanguage(initial: string | null, external?: string | null): Promise<{
        mounted: string | null;
        afterOverride: string | null;
        afterInherit: string | null;
        afterDispose: string | null;
      }>;
      testLanguageOwnerSplice(): Promise<{
        externalLanguage: string | null;
        restoredLanguage: string | null;
      }>;
    };
  }
}

async function ready(page: Page) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1')).toHaveText('a');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
}

async function assertCommittedHead(page: Page, route: string) {
  await expect(page.locator('h1')).toHaveText(route);
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);

  const titles = page.locator('head > title');
  await expect(titles).toHaveCount(1);
  await expect(page).toHaveTitle(`Route ${route}`);

  const descriptions = page.locator('head > meta[name="description"]');
  await expect(descriptions).toHaveCount(1);
  await expect(descriptions).toHaveAttribute('content', route);

  const stylesheets = page.locator('head > link[rel="stylesheet"]');
  await expect(stylesheets).toHaveCount(1);
  await expect(stylesheets).toHaveAttribute('href', `/style/${route}.css`);

  const inlineStyles = page.locator('head > style[data-yv]');
  await expect(inlineStyles).toHaveCount(1);
  await expect.poll(() => inlineStyles.evaluate(node => node.textContent)).toBe('.spacer { height: 2000px }');
}

test('repeated route commits keep one current copy of each head metadata node', async ({ page }) => {
  await ready(page);
  await assertCommittedHead(page, 'a');

  for (let cycle = 0; cycle < 3; cycle++) {
    for (const route of ['b', 'c', 'a', 'b']) {
      await page.evaluate(path => window.fixture.app.history.navigate(path), `/${route}`);
      await assertCommittedHead(page, route);
    }
  }
});

test('document language hydrates, inherits on navigation, restores on Back, and rolls back failed heads', async ({ page }) => {
  await page.goto('/lang-es?tab=overview');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('h1')).toHaveText('lang-es');
  await expect(page.getByText('lang-region-overview')).toBeVisible();

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.goBack();
  await expect(page.locator('h1')).toHaveText('lang-es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');

  await page.evaluate(() => window.fixture.app.history.navigate('/lang-es?tab=details'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByText('lang-region-details')).toBeVisible();
  await expect(page.locator('h1')).toHaveText('lang-es');

  await page.evaluate(() => window.fixture.app.history.navigate('/badhead'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('h1')).toHaveText('lang-es');
  await expect(page.getByText('lang-region-details')).toBeVisible();
});

test('unconfigured browser mounts preserve host language and owner-safe cleanup', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);

  expect(await page.evaluate(() => window.fixture.testUnconfiguredLanguage('de')))
    .toEqual({ mounted: 'de', afterOverride: 'es', afterInherit: 'de', afterDispose: 'de' });
  expect(await page.evaluate(() => window.fixture.testUnconfiguredLanguage(null)))
    .toEqual({ mounted: null, afterOverride: 'es', afterInherit: null, afterDispose: null });
  expect(await page.evaluate(() => window.fixture.testUnconfiguredLanguage('de', 'fr')))
    .toEqual({ mounted: 'de', afterOverride: 'es', afterInherit: 'de', afterDispose: 'fr' });

  expect(await page.evaluate(() => window.fixture.testLanguageOwnerSplice()))
    .toEqual({ externalLanguage: 'it', restoredLanguage: 'de' });
});


test('composite region canonical follows the view and survives a failed head update', async ({ page }) => {
  await page.goto('/canonical-region?tab=analytics/overview');
  await expect(page.getByText('canonical-overview')).toBeVisible();
  const canonical = page.locator('head > link[rel="canonical"]');
  const check = async (href: string) => {
    await expect(canonical).toHaveCount(1);
    await expect(canonical).toHaveAttribute('href', href);
    await expect(page.locator('head > link[rel="stylesheet"][href="/style/chrome.css"]')).toHaveCount(1);
    await expect(page.locator('head > link[rel="alternate"][href="/alternate"]')).toHaveCount(1);
  };
  await check('/overview');
  await page.evaluate(() => window.fixture.app.history.navigate('/canonical-region?tab=analytics/details'));
  await expect(page.getByText('canonical-details')).toBeVisible();
  await check('/details');
  await page.evaluate(() => window.fixture.app.history.navigate('/canonical-region?tab=analytics/inherited'));
  await expect(page.getByText('canonical-inherited')).toBeVisible();
  await check('/chrome');
  await page.evaluate(() => window.fixture.app.history.navigate('/canonical-region?tab=analytics/broken'));
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  await expect(page.getByText('canonical-inherited')).toBeVisible();
  await check('/chrome');
});
