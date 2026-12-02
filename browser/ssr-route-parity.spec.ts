import { test, expect } from '@playwright/test';

function readSSRFields(html: string) {
  const bootstrap = /<script type="application\/json" id="ssr"([^>]*)>([\s\S]*?)<\/script>/.exec(html);
  if (!bootstrap) throw new Error('SSR document did not include its bootstrap payload');
  const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(html)?.[1];
  const description = /<meta\b(?=[^>]*\bname="description")(?=[^>]*\bcontent="([^"]*)")[^>]*>/.exec(html)?.[1];
  const css = /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="([^"]+)")[^>]*>/.exec(html)?.[1];
  return {
    title,
    description,
    css,
    bootstrapOwner: /\bdata-yvee-owner="([^"]*)"/.exec(bootstrap[1])?.[1],
    bootstrapData: JSON.parse(bootstrap[2]),
    body: /<h1[^>]*>a<\/h1>/.test(html),
  };
}

test('HTTP SSR status, bootstrap and hydrated route state stay in parity', async ({ page, request }) => {
  const direct = await request.get('/a');
  expect(direct.status()).toBe(200);
  const serverState = readSSRFields(await direct.text());
  expect(serverState).toEqual({
    title: 'Route a', description: 'a', css: '/style/a.css',
    bootstrapOwner: 'fixture', bootstrapData: {}, body: true,
  });

  const missing = await request.get('/missing/nested');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toMatch(/<body id="fixture" data-error="404">/);

  const response = await page.goto('/a');
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page).toHaveTitle(serverState.title!);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', serverState.description!);
  await expect(page.locator('link[rel="stylesheet"][href="/style/a.css"]')).toHaveCount(1);
  await expect(page.locator('#ssr')).toHaveAttribute('data-yvee-owner', serverState.bootstrapOwner!);
  expect(await page.locator('#ssr').evaluate(node => JSON.parse(node.textContent!))).toEqual(serverState.bootstrapData);
  expect(await page.evaluate(() => window.fixture.app.data)).toEqual(serverState.bootstrapData);
  await expect(page.locator('body')).not.toHaveAttribute('data-error', /.+/);

  const missingResponse = await page.goto('/missing/nested');
  expect(missingResponse?.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page.locator('body')).toHaveAttribute('data-error', '404');
  await expect(page.locator('main[role="status"]')).toHaveText('Page not found: /missing/nested');

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await expect(page.locator('h1')).toHaveText('b');
  await expect(page).toHaveTitle('Route b');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'b');
  await expect(page.locator('link[rel="stylesheet"][href="/style/b.css"]')).toHaveCount(1);
  await expect(page.locator('body')).not.toHaveAttribute('data-error', /.+/);
});
