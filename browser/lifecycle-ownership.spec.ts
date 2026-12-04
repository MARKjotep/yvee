import { expect, test, type Page } from '@playwright/test';

type LifecycleWindow = Window & {
  fixture: {
    app: { history: { navigate(path: string): void }; loading: { value: boolean }; dispose(): void };
    metrics: { pages: number; pageEvents: number };
    dispose(): void;
    secondary(): Promise<{ other: { dispose(): void }; stop(): void }>;
  };
  transitionErrors?: string[];
  secondaryStop?: () => void;
};

async function ready(page: Page, path = '/a') {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
}

async function navigate(page: Page, path: string, heading: string) {
  await page.evaluate(pathname => (window as LifecycleWindow).fixture.app.history.navigate(pathname), path);
  await expect(page.locator('h1').first()).toHaveText(heading);
  await expect.poll(() => page.evaluate(() => (window as LifecycleWindow).fixture.app.loading.value)).toBe(false);
}

async function expectOnePageResource(page: Page) {
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pages)).toBe(1);
  const previous = await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents);
  await page.evaluate(() => window.dispatchEvent(new Event('page-resource')));
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents)).toBe(previous + 1);
}

test('conditional replacement, failed transition and recovery retain one page owner', async ({ page }) => {
  await ready(page, '/text-identity');

  const firstBranch = page.locator('[data-branch="first"]');
  await expect(firstBranch).toHaveText('first branch');
  await page.getByRole('button', { name: 'Update branch' }).click();
  await expect(page.locator('[data-branch="second"]')).toHaveText('second branch');
  await expect(firstBranch).toHaveCount(0);
  await expect(page.locator('[data-branch]')).toHaveCount(1);
  await expectOnePageResource(page);

  await page.evaluate(() => {
    const app = (window as LifecycleWindow).fixture.app;
    (window as LifecycleWindow).transitionErrors = [];
    (app as unknown as { onError: (error: unknown) => void }).onError = error => {
      (window as LifecycleWindow).transitionErrors!.push(String(error));
    };
  });
  await navigate(page, '/badcommit', 'Text identity');
  await expect.poll(() => page.evaluate(() => (window as LifecycleWindow).transitionErrors?.length)).toBe(1);
  await expectOnePageResource(page);

  await navigate(page, '/c', 'c');
  await expectOnePageResource(page);

  await page.evaluate(() => (window as LifecycleWindow).fixture.app.dispose());
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pages)).toBe(0);
  const afterDispose = await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents);
  await page.evaluate(() => window.dispatchEvent(new Event('page-resource')));
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents)).toBe(afterDispose);
});

test('stopping either independent app releases only its own page resources', async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => {
    const { stop } = await (window as LifecycleWindow).fixture.secondary();
    (window as LifecycleWindow).secondaryStop = stop;
  });
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pages)).toBe(2);

  await navigate(page, '/b', 'b');
  await expect(page.locator('#secondary h1')).toHaveText('a');
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pages)).toBe(2);

  await page.evaluate(() => (window as LifecycleWindow).secondaryStop!());
  await expect(page.locator('body > main h1')).toHaveText('b');
  await expectOnePageResource(page);

  await page.evaluate(() => (window as LifecycleWindow).fixture.dispose());
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pages)).toBe(0);
  const afterDispose = await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents);
  await page.evaluate(() => window.dispatchEvent(new Event('page-resource')));
  expect(await page.evaluate(() => (window as LifecycleWindow).fixture.metrics.pageEvents)).toBe(afterDispose);
});
