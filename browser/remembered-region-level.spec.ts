import { expect, test, type Page } from '@playwright/test';

const demo = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}`;

const dashboardNav = (page: Page) => page.getByRole('navigation', { name: 'Dashboard' });
const analyticsNav = (page: Page) => page.getByRole('navigation', { name: 'Analytics' });

async function ready(page: Page, path: string) {
  const response = await page.goto(`${demo}${path}`);
  expect(response?.status(), `SSR status for ${path}`).toBe(200);
  await expect(page.locator('body')).toHaveAttribute('data-yvee-ready', 'true');
}

test('a level reopens its last view after a top-level tab round-trip', async ({ page }) => {
  await ready(page, '/dashboard');

  await dashboardNav(page).getByRole('link', { name: /Analytics/ }).click();
  await expect(page.getByRole('heading', { name: 'Traffic that pays attention.' })).toBeVisible();

  await analyticsNav(page).getByRole('link', { name: 'Retention' }).click();
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\?tab=analytics(?:%2F|\/)retention$/);

  // The top-level tab leaves the level entirely; coming back must not reset it
  // to the declared default view.
  await dashboardNav(page).getByRole('link', { name: /Overview/ }).click();
  await expect(page.getByRole('heading', { name: 'Operations at a glance.' })).toBeVisible();
  await expect(analyticsNav(page)).toHaveCount(0);

  await dashboardNav(page).getByRole('link', { name: /Analytics/ }).click();
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\?tab=analytics(?:%2F|\/)retention$/);
  await expect(analyticsNav(page).getByRole('link', { name: 'Retention' }))
    .toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Traffic that pays attention.' })).toHaveCount(0);
});

test('a deep-linked level view keeps the same round-trip behavior', async ({ page }) => {
  await ready(page, '/dashboard?tab=analytics/retention');
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();

  await dashboardNav(page).getByRole('link', { name: /Overview/ }).click();
  await expect(page.getByRole('heading', { name: 'Operations at a glance.' })).toBeVisible();

  await dashboardNav(page).getByRole('link', { name: /Analytics/ }).click();
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\?tab=analytics(?:%2F|\/)retention$/);
});

test('cross-route recall still restores the whole composite region', async ({ page }) => {
  await ready(page, '/dashboard?tab=analytics/retention');
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();

  // Leave through a normal in-app link, then return through the shared nav's
  // bare Dashboard link. The existing flat recall restores the composite id.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Features' }).click();
  await expect(page.getByRole('heading', { name: 'Features route' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\?tab=analytics(?:%2F|\/)retention$/);

  // The level's own memory still applies after the flat recall round trip.
  await dashboardNav(page).getByRole('link', { name: /Overview/ }).click();
  await expect(page.getByRole('heading', { name: 'Operations at a glance.' })).toBeVisible();
  await dashboardNav(page).getByRole('link', { name: /Analytics/ }).click();
  await expect(page.getByRole('heading', { name: 'Cohorts that stick around.' })).toBeVisible();
});
