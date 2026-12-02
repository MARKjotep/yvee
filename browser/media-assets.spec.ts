import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

const demoBaseURL = `http://127.0.0.1:${process.env.YVEE_BUN_PORT ?? 3852}`;
const fixtureBaseURL = `http://127.0.0.1:${process.env.YVEE_FIXTURE_PORT ?? 3851}`;
const heroPath = '/assets/greenhouse-hero.png';

test('demo PNG is served at its stable public path and decodes in the browser', async ({ page, request }) => {
  const first = await request.get(`${demoBaseURL}${heroPath}`);
  expect(first.status()).toBe(200);
  expect(first.headers()['content-type']).toMatch(/^image\/png(?:;|$)/);
  const firstBytes = await first.body();
  expect(firstBytes.byteLength).toBeGreaterThan(100);
  expect([...firstBytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

  const second = await request.get(`${demoBaseURL}${heroPath}`);
  expect(second.status()).toBe(200);
  const secondBytes = await second.body();
  expect(secondBytes).toEqual(firstBytes);
  expect(createHash('sha256').update(secondBytes).digest('hex'))
    .toBe(createHash('sha256').update(firstBytes).digest('hex'));

  await page.goto(`${demoBaseURL}/studio`);
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveAttribute('href', heroPath);
  await expect(page.locator('link[rel="stylesheet"][href="/styles/studio.css"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(async path => {
    const image = new Image();
    image.src = path;
    await image.decode();
    return { complete: image.complete, width: image.naturalWidth, height: image.naturalHeight };
  }, heroPath)).toEqual({ complete: true, width: 1536, height: 1024 });

  const background = await page.locator('.studio-hero').evaluate(element => getComputedStyle(element).backgroundImage);
  expect(background).toContain(`${demoBaseURL}${heroPath}`);
});

test('checked-in SVG is served with its image MIME and decodes in the browser', async ({ page }) => {
  const svgPath = '/__yvee_fixture__/fixture.svg';
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === svgPath);
  await page.goto(`${fixtureBaseURL}/`);
  const decoded = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return { complete: image.complete, width: image.naturalWidth, height: image.naturalHeight };
  }, `${fixtureBaseURL}${svgPath}`);
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^image\/svg\+xml(?:;|$)/);
  const body = (await response.body()).toString('utf8');
  expect(body).toContain('<svg');
  expect(body).toContain('fill="#123456"');
  expect(decoded).toEqual({ complete: true, width: 1, height: 1 });
});
