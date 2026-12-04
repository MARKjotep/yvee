import { expect, test } from '@playwright/test';

type FixtureWindow = {
  fixture: { setAttribute(element: Element, name: string, value: unknown): void };
};

test('rejected data links never become navigable and external HTTP anchors retain native navigation', async ({ page }) => {
  await page.goto('/sanitized-html');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const unsafe = await page.evaluate(() => {
    const fixture = (window as unknown as FixtureWindow).fixture;
    const anchor = document.createElement('a');
    anchor.id = 'unsafe-url';
    anchor.textContent = 'unsafe';
    document.body.append(anchor);
    const attempts: string[] = [];
    for (const value of ['data:text/html,<script>location.href="https://example.test/escaped"</script>', 'data:image/png;base64,YQ==']) {
      try {
        fixture.setAttribute(anchor, 'href', value);
        attempts.push('accepted');
      } catch {
        attempts.push(anchor.getAttribute('href') ?? 'rejected');
      }
    }
    return { attempts, href: anchor.getAttribute('href') };
  });
  expect(unsafe).toEqual({ attempts: ['rejected', 'rejected'], href: null });

  await page.route('https://example.test/external-link', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>External destination</title><h1>External destination</h1>',
  }));
  await page.evaluate(() => {
    const fixture = (window as unknown as FixtureWindow).fixture;
    const anchor = document.createElement('a');
    anchor.id = 'external-url';
    anchor.textContent = 'External link';
    document.body.append(anchor);
    fixture.setAttribute(anchor, 'href', 'https://example.test/external-link');
  });
  await page.locator('#external-url').click();
  await expect(page).toHaveURL('https://example.test/external-link');
  await expect(page).toHaveTitle('External destination');
});
