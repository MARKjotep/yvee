import { test, expect } from '@playwright/test';

test('enforcing Trusted Types rejects the framework mount parser sink in Chromium', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Trusted Types enforcement is verified with Chromium only');

  const policyErrors: Array<{ message: string; stack: string }> = [];
  page.on('pageerror', error => policyErrors.push({ message: error.message, stack: error.stack ?? '' }));
  await page.goto('/trusted-types');

  await expect.poll(() => policyErrors.length).toBeGreaterThan(0);
  expect(policyErrors).toHaveLength(1);
  expect(policyErrors[0]!.message).toMatch(/^Failed to set the 'innerHTML' property on 'Element': .*requires 'TrustedHTML' assignment\.$/);
  expect(policyErrors[0]!.stack).toMatch(/at mountRoot \(http:\/\/[^\s]+\/client\.js:/);
  expect(policyErrors[0]!.stack).toMatch(/at async YveeClient\.mount \(/);
  await expect(page.locator('html')).not.toHaveAttribute('data-ready', 'yes');
});
