import { expect, test } from '@playwright/test';

type RefFixture = {
  refTarget: { element: HTMLButtonElement | undefined };
  app: { history: { navigate(path: string): void } };
  replaceRefTarget(): Promise<void>;
};

test('mount assigns the real element and stale owner cleanup preserves the replacement', async ({ page }) => {
  await page.goto('/refs');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const original = page.locator('body > main #ref-target');
  await expect(original).toHaveCount(1);
  expect(await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: RefFixture }).fixture;
    return fixture.refTarget.element === document.querySelector('body > main #ref-target');
  })).toBe(true);

  const oldNode = await original.evaluateHandle(element => element);
  await page.evaluate(async () => await (window as unknown as { fixture: RefFixture }).fixture.replaceRefTarget());
  const replacement = page.locator('body > main #ref-target');
  await expect(replacement).toHaveText('Replacement target');
  expect(await oldNode.evaluate(element => element.isConnected)).toBe(false);
  const replacementOwnsRef = await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: RefFixture }).fixture;
    return fixture.refTarget.element === document.querySelector('body > main #ref-target');
  });
  expect(replacementOwnsRef).toBe(true);
  await oldNode.dispose();
});

test('external removal leaves the Ref until the next OZ staging sweep', async ({ page }) => {
  await page.goto('/refs');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  const detached = await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: RefFixture }).fixture;
    const element = fixture.refTarget.element!;
    element.remove();
    return fixture.refTarget.element === element && !element.isConnected;
  });
  expect(detached).toBe(true);

  await page.evaluate(() => (window as unknown as { fixture: RefFixture }).fixture.app.history.navigate('/b'));
  await expect(page.locator('body > main h1')).toHaveText('b');
  await expect.poll(() => page.evaluate(() => (window as unknown as { fixture: RefFixture }).fixture.refTarget.element)).toBeUndefined();
});
