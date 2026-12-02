import { expect, test } from '@playwright/test';

type CSRFWindow = Window & {
  csrfRequest: <T>(input: RequestInfo | URL, options: {
    method: string;
    cache: RequestCache;
    validate: (value: unknown) => value is T;
    csrf: boolean | { endpoint?: string | false; allowedOrigins?: readonly string[] };
  }) => Promise<T>;
};

test('requestJSON rejects a network failure while the browser context is offline', async ({ context, page }, testInfo) => {
  expect(testInfo.project.retries).toBe(0);
  await page.goto('/csrf-origins');

  const online = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok: boolean } =>
      typeof value === 'object' && value !== null && 'ok' in value && value.ok === true;
    return (window as unknown as CSRFWindow).csrfRequest('/csrf-ok', {
      method: 'GET', cache: 'no-store', validate, csrf: false,
    });
  });
  expect(online).toEqual({ ok: true });

  const failedRequests: string[] = [];
  page.on('requestfailed', request => {
    if (request.url().endsWith('/csrf-ok')) failedRequests.push(request.url());
  });
  await context.setOffline(true);

  const outcome = await page.evaluate(async () => {
    const validate = (value: unknown): value is { ok: boolean } =>
      typeof value === 'object' && value !== null && 'ok' in value && value.ok === true;
    try {
      const value = await (window as unknown as CSRFWindow).csrfRequest('/csrf-ok', {
        method: 'GET', cache: 'no-store', validate, csrf: false,
      });
      return { status: 'resolved' as const, value };
    } catch (error) {
      return {
        status: 'rejected' as const,
        isTypeError: error instanceof TypeError,
        name: error instanceof Error ? error.name : typeof error,
      };
    }
  });

  expect(outcome).toEqual({ status: 'rejected', isTypeError: true, name: 'TypeError' });
  expect(failedRequests).toHaveLength(1);
});
