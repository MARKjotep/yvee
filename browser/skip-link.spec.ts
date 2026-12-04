import { expect, test } from '@playwright/test';

test('skip link uses native keyboard activation and focuses the main content target', async ({ page }) => {
  await page.goto('/skip-link');

  const skipLink = page.getByRole('link', { name: 'Skip to main content' });
  const main = page.locator('#main-content');
  await expect(skipLink).toHaveAttribute('href', '/skip-link#main-content');
  await expect(main).toHaveAttribute('id', 'main-content');
  await expect(main).toHaveAttribute('tabindex', '-1');

  // Route navigation may focus its heading before the earlier skip link. Tab
  // order is covered by the shared accessibility suite; start activation here
  // with the skip link focused so the keyboard Enter path remains deterministic.
  await skipLink.focus();

  // Activate through the keyboard so fragment navigation owns the move.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/skip-link#main-content$/);
  await expect(main).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/skip-link$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/skip-link#main-content$/);
  await expect(main).toBeFocused();
});
