import { expectSSRModule } from "./fixture/ssr-module-evidence";
import { test, expect } from '@playwright/test';

test('Bun sample navigates through its persistent navigation links', async ({ page }) => {
  const baseURL = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}`;
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  const moduleRequests: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'script' && new URL(request.url()).pathname === '/client/index.js') moduleRequests.push(request.url());
  });
  const initial = await page.goto(baseURL);
  await expectSSRModule(page, initial, '/client/index.js');
  await expect(page.locator('body')).toHaveAttribute('data-yvee-ready', 'true');
  expect(moduleRequests).toHaveLength(1);
  await page.evaluate(() => Object.assign(window, { sampleSession: 'preserved' }));
  for (const [label, path, heading] of [['Features', '/features', 'Features route'], ['Studio', '/studio', 'Make room for better ideas.'], ['SSR data', '/metadata', 'One request, two runtimes.']] as const) {
    await page.getByRole('navigation', { name: 'Main navigation' }).getByText(label, { exact: true }).click();
    await expect(page).toHaveURL(new URL(path, baseURL).href);
    await expect(page.locator('h1')).toContainText(heading, { timeout: 12_000 });
    expect(moduleRequests).toHaveLength(1);
    expect(await page.evaluate(() => (window as unknown as { sampleSession?: string }).sampleSession)).toBe('preserved');
  }
  expect(errors).toEqual([]);
});
