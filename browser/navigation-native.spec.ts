import { test, expect, type Page } from '@playwright/test';

async function ready(page: Page) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

async function observeDefaultPrevented(page: Page) {
  await page.evaluate(() => {
    (window as Window & { lastLinkDefaultPrevented?: boolean }).lastLinkDefaultPrevented = false;
    document.addEventListener('click', event => {
      (window as Window & { lastLinkDefaultPrevented?: boolean }).lastLinkDefaultPrevented = event.defaultPrevented;
    }, { once: true });
  });
}

async function wasDefaultPrevented(page: Page) {
  return page.evaluate(() =>
    (window as Window & { lastLinkDefaultPrevented?: boolean }).lastLinkDefaultPrevented,
  );
}

async function expectCurrentRouteA(page: Page) {
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.locator('h1').first()).toHaveText('a');
}

test('intercepts only an ordinary primary in-app link click', async ({ page }) => {
  await ready(page);
  await observeDefaultPrevented(page);
  await page.getByRole('link', { name: 'Go B', exact: true }).click();

  expect(await wasDefaultPrevented(page)).toBe(true);
  await expect(page).toHaveURL(/\/b$/);
  await expect(page.locator('h1').first()).toHaveText('b');
});

test('middle clicks and each modifier retain native handling', async ({ page, context }) => {
  await ready(page);
  page.on('popup', popup => { void popup.close(); });

  const cases = [
    { name: 'middle button', button: 'middle' as const, modifiers: [] as ('Control' | 'Meta' | 'Shift' | 'Alt')[] },
    { name: 'Control', button: 'left' as const, modifiers: ['Control'] as ('Control' | 'Meta' | 'Shift' | 'Alt')[] },
    { name: 'Meta', button: 'left' as const, modifiers: ['Meta'] as ('Control' | 'Meta' | 'Shift' | 'Alt')[] },
    { name: 'Shift', button: 'left' as const, modifiers: ['Shift'] as ('Control' | 'Meta' | 'Shift' | 'Alt')[] },
    { name: 'Alt', button: 'left' as const, modifiers: ['Alt'] as ('Control' | 'Meta' | 'Shift' | 'Alt')[] },
  ];

  for (const item of cases) {
    await test.step(item.name, async () => {
      await expectCurrentRouteA(page);
      await page.evaluate(() => {
        (window as Window & { __nativeClickSentinel?: boolean }).__nativeClickSentinel = true;
      });
      await observeDefaultPrevented(page);
      await page.getByRole('link', { name: 'Go B', exact: true }).click({
        button: item.button,
        modifiers: item.modifiers,
      });
      const defaultPrevented = await wasDefaultPrevented(page);
      if (defaultPrevented !== undefined) {
        expect(defaultPrevented, item.name).toBe(false);
      }
      if (new URL(page.url()).pathname === '/b') {
        // Some browser engines (including Playwright WebKit on this runner)
        // perform native modified activations in the current tab; others open
        // a separate context. A lost sentinel proves this was a document load,
        // not an in-app history transition.
        expect(await page.evaluate(() =>
          (window as Window & { __nativeClickSentinel?: boolean }).__nativeClickSentinel,
        )).toBeUndefined();
        await expect(page.locator('h1').first()).toHaveText('b');
        await page.goBack();
        await expectCurrentRouteA(page);
      } else {
        await expectCurrentRouteA(page);
        expect(await page.evaluate(() =>
          (window as Window & { __nativeClickSentinel?: boolean }).__nativeClickSentinel,
        )).toBe(true);
      }
    });
  }

  for (const popup of context.pages().filter(candidate => candidate !== page)) {
    await popup.close();
  }
});

test('target, download and external anchors retain native default behavior', async ({ page }) => {
  await page.route('https://example.com/**', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>External destination</title><h1>External destination</h1>',
  }));
  await ready(page);
  page.on('popup', popup => { void popup.close(); });

  await test.step('target blank', async () => {
    await observeDefaultPrevented(page);
    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Target', exact: true }).click();
    const popup = await popupPromise;
    expect(await wasDefaultPrevented(page)).toBe(false);
    await popup.close();
    await expectCurrentRouteA(page);
  });

  await test.step('download attribute', async () => {
    await observeDefaultPrevented(page);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(await wasDefaultPrevented(page)).toBe(false);
    expect(download.suggestedFilename()).toBeTruthy();
    await expectCurrentRouteA(page);
  });

  await test.step('external origin', async () => {
    await page.getByRole('link', { name: 'External', exact: true }).click();
    await expect(page).toHaveURL('https://example.com/');
    await expect(page.getByRole('heading', { name: 'External destination' })).toBeVisible();
  });
});
