import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    fixture: {
      app: {
        history: { navigate(path: string): unknown };
        loading: { value: boolean };
      };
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
