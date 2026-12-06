import { test, expect } from '@playwright/test';

test('layout subscription survives navigation and ends on unmount', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const result = await page.evaluate(() => (window as unknown as { layoutOwnershipProbe(): Promise<unknown> }).layoutOwnershipProbe());
  expect(result).toEqual({ before: 'mounted', after: 'navigated', afterNavigation: 0, cleanups: 1, seen: ['mounted', 'navigated'] });
});

test('a superseded pending layout cannot replace the new mount', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const result = await page.evaluate(() => (window as unknown as { layoutPendingProbe(): Promise<unknown> }).layoutPendingProbe());
  expect(result).toEqual({ afterRemount: [0], afterStale: [0, 10], displayed: '1', final: [0, 10, 1] });
});

test('hydration and mount failures release their layout resources', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const result = await page.evaluate(() => (window as unknown as { layoutFailureProbe(): Promise<Record<string, unknown>> }).layoutFailureProbe());
  expect(result).toMatchObject({
    adopted: true, beforeHydrationStop: 1, hydrationCleanups: 2,
    missingLayoutCalls: 0, missingDisposed: true,
    cleanupOrder: ['layout', 'app'], primary: 'layout failure', cleanupCount: 2,
    bindingCleanups: 1, bindingFailure: 'binding failed', rollback: '<i>previous</i>',
  });
  expect(result.missingError).toContain('mount element not found');
});

test('rollback retains the binding failure even when both cleanup steps throw', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const result = await page.evaluate(() => (window as unknown as { mountRollbackErrorProbe(): Promise<unknown> }).mountRollbackErrorProbe());
  expect(result).toEqual({ called: ['retire', 'head'], errors: ['binding primary', 'retire failure', 'head failure'], primaryPreserved: true, markup: '<i>original</i>', originalRestored: true });
});
