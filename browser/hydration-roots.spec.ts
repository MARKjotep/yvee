import { expect, test, type Page } from '@playwright/test';

type HydrationRootsWindow = Window & {
  fixture: {
    app: { dispose(): void };
    metrics: { clicks: number; live: number; pages: number; pageEvents: number };
    reused: boolean;
    secondary(): Promise<{ other: { dispose(): void }; stop(): void }>;
  };
  secondaryStop?: () => void;
};

async function ready(page: Page) {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('body > main button')).toBeVisible();
}

async function dispatchPageResource(page: Page, expectedListeners: number) {
  const before = await page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.pageEvents);
  await page.evaluate(() => window.dispatchEvent(new Event('page-resource')));
  await expect.poll(() => page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.pageEvents)).toBe(before + expectedListeners);
}

test('overlapping hydrated roots isolate effects and release only the secondary owner', async ({ page }) => {
  await ready(page);

  expect(await page.evaluate(() => (window as HydrationRootsWindow).fixture.reused)).toBe(true);
  expect(await page.evaluate(() => {
    const { live, pages } = (window as HydrationRootsWindow).fixture.metrics;
    return { live, pages };
  })).toEqual({ live: 1, pages: 1 });

  await page.evaluate(async () => {
    const { stop } = await (window as HydrationRootsWindow).fixture.secondary();
    (window as HydrationRootsWindow).secondaryStop = stop;
  });
  await expect(page.locator('#secondary button')).toBeVisible();
  expect(await page.evaluate(() => {
    const { live, pages } = (window as HydrationRootsWindow).fixture.metrics;
    return { live, pages };
  })).toEqual({ live: 2, pages: 2 });
  await dispatchPageResource(page, 2);

  await page.evaluate(() => (window as HydrationRootsWindow).secondaryStop!());
  // Disposing an app tears down its bindings/resources but does not clear its
  // mounted DOM. Verify that the retained button is inert after its owner stops.
  await expect(page.locator('#secondary button')).toHaveCount(1);
  expect(await page.evaluate(() => {
    const { live, pages } = (window as HydrationRootsWindow).fixture.metrics;
    return { live, pages };
  })).toEqual({ live: 1, pages: 1 });
  await dispatchPageResource(page, 1);
  const clicksAfterPrimary = await page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.clicks);
  await page.locator('#secondary button').click();
  expect(await page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.clicks)).toBe(clicksAfterPrimary);

  const clicksBefore = await page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.clicks);
  await page.locator('body > main button').click();
  await expect.poll(() => page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.clicks)).toBe(clicksBefore + 1);
  expect(await page.evaluate(() => (window as HydrationRootsWindow).fixture.metrics.live)).toBe(1);

  await page.evaluate(() => (window as HydrationRootsWindow).fixture.app.dispose());
  expect(await page.evaluate(() => {
    const { live, pages } = (window as HydrationRootsWindow).fixture.metrics;
    return { live, pages };
  })).toEqual({ live: 0, pages: 0 });
  await dispatchPageResource(page, 0);
});
