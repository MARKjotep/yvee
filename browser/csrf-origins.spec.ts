import { expect, test } from '@playwright/test';

type CSRFWindow = Window & {
  csrfRequest: <T>(input: RequestInfo | URL, options: {
    method: string;
    body?: string;
    validate: (value: unknown) => value is T;
    csrf: boolean | { endpoint?: string | false; allowedOrigins?: readonly string[] };
  }) => Promise<T>;
};

test('CSRF uses checked browser base URLs and refuses request/mint redirects', async ({ page }) => {
  const externalHits: string[] = [];
  await page.route('https://evil.test/**', async (route) => {
    externalHits.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ok: true, token: 'unexpected' }),
    });
  });
  await page.goto('/csrf-origins');

  await page.evaluate(() => { document.cookie = 'csrf_token=browser-secret; path=/'; });
  const sameOrigin = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok?: boolean } => typeof value === 'object' && value !== null;
    const run = (window as CSRFWindow).csrfRequest;
    return run('/csrf-ok', {
      method: 'POST', body: JSON.stringify({ value: 1 }), validate,
      csrf: { endpoint: false },
    });
  });
  expect(sameOrigin).toEqual({ ok: true });

  await page.evaluate(() => {
    const base = document.createElement('base');
    base.href = 'https://evil.test/base/';
    document.head.prepend(base);
  });
  const baseBlocked = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok?: boolean } => typeof value === 'object' && value !== null;
    try {
      await (window as CSRFWindow).csrfRequest('submit', {
        method: 'POST', body: JSON.stringify({ value: 2 }), validate,
        csrf: { endpoint: false },
      });
      return 'sent';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(baseBlocked).toContain('request origin is not allowed');
  expect(externalHits).toEqual([]);
  await page.evaluate(() => document.querySelector('base')?.remove());

  const requestRedirect = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok?: boolean } => typeof value === 'object' && value !== null;
    try {
      await (window as CSRFWindow).csrfRequest('/csrf-redirect', {
        method: 'POST', body: JSON.stringify({ value: 3 }), validate,
        csrf: { endpoint: false },
      });
      return 'sent';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(requestRedirect).toContain('redirect');
  expect(externalHits).toEqual([]);

  await page.evaluate(() => { document.cookie = 'csrf_token=; Max-Age=0; path=/'; });
  const mintRedirect = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok?: boolean } => typeof value === 'object' && value !== null;
    try {
      await (window as CSRFWindow).csrfRequest('/csrf-protected', {
        method: 'POST', body: JSON.stringify({ value: 4 }), validate,
        csrf: { endpoint: '/csrf-mint-redirect' },
      });
      return 'sent';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(mintRedirect).toContain('redirect');
  expect(externalHits).toEqual([]);
});
