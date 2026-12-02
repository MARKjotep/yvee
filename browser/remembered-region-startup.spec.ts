import { expect, test, type Page } from '@playwright/test';

const referenceApp = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}`;

async function seedConflictingRememberedRegion(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('yvee:region:/dashboard', JSON.stringify({
      regionParam: 'tab',
      id: 'analytics',
      regionIds: ['overview', 'analytics', 'settings'],
    }));
  });
}

test('initial SSR and hydration use the default region despite a stored region', async ({ page }) => {
  await seedConflictingRememberedRegion(page);

  const initial = await page.goto(`${referenceApp}/dashboard`);
  expect(initial?.status()).toBe(200);
  const initialHTML = await initial!.text();
  expect(initialHTML).toContain('Operations at a glance.');
  expect(initialHTML).not.toContain('Top routes');

  await expect(page.locator('body')).toHaveAttribute('data-yvee-ready', 'true');
  await expect(page.getByRole('heading', { name: 'Operations at a glance.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Top routes' })).toHaveCount(0);
  await expect(page).toHaveURL(`${referenceApp}/dashboard`);
});

test('initial SSR and hydration honor the explicit region URL over stored state', async ({ page }) => {
  await seedConflictingRememberedRegion(page);

  const explicit = await page.goto(`${referenceApp}/dashboard?tab=settings`);
  expect(explicit?.status()).toBe(200);
  const explicitHTML = await explicit!.text();
  expect(explicitHTML).toContain('Make the workspace yours.');
  expect(explicitHTML).not.toContain('Operations at a glance.');

  await expect(page.locator('body')).toHaveAttribute('data-yvee-ready', 'true');
  await expect(page.getByRole('heading', { name: 'Make the workspace yours.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Operations at a glance.' })).toHaveCount(0);
});
