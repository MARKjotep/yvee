import { test, expect } from '@playwright/test';
import type {} from './lifecycle.spec';

test('JavaScript-disabled SSR keeps rendered content and the error status marker', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    const ok = await page.goto('/a');
    expect(ok?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('a');
    await expect(page.locator('#ssr')).toHaveAttribute('type', 'application/json');
    await expect(page.locator('body')).not.toHaveAttribute('data-error', /.+/);

    await page.goto('/missing/nested');
    await expect(page.locator('body')).toHaveAttribute('data-error', '404');
  } finally {
    await page.close();
  }
});

test('SSR matching adoption waits for the nonce script and mismatch replacement discards pre-ready input', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      (window as unknown as { cspViolations: string[] }).cspViolations.push(event.violatedDirective);
    });
    (window as unknown as { cspViolations: string[] }).cspViolations = [];
  });

  let releaseClient!: () => void;
  const clientGate = new Promise<void>(resolve => { releaseClient = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/client.js') {
      await clientGate;
      await route.continue();
      return;
    }
    if (url.pathname === '/a') {
      const response = await route.fetch();
      const html = (await response.text()).replace(/(<h1[^>]*>a<\/h1>)/, '$1<input id="early-input">');
      await route.fulfill({ response, body: html });
      return;
    }
    await route.continue();
  });

  try {
    await page.goto('/a?csp', { waitUntil: 'commit' });
    await expect(page.locator('#early-input')).toBeVisible();
    await page.locator('#early-input').fill('typed before readiness');
    // Browsers intentionally hide nonce attributes from getAttribute(); the
    // DOM nonce property exposes the active CSP nonce to script.
    await expect.poll(() => page.locator('#ssr').evaluate(script => (script as HTMLScriptElement).nonce)).toMatch(/.+/);
    releaseClient();
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
    await expect(page.locator('#early-input')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveText('a');
    expect(await page.evaluate(() => window.fixture.reused)).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)).toEqual([]);
    expect(violations).toEqual([]);
  } finally {
    releaseClient();
  }
});

test('a secondary root cannot consume the primary root bootstrap payload', async ({ page }) => {
  await page.route('**/*', async route => {
    if (new URL(route.request().url()).pathname !== '/a') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script type="application\/json" id="ssr"[^>]*>)[\s\S]*?(<\/script>)/,
      '$1{"private":"primary-only"}$2',
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  expect(await page.evaluate(() => window.fixture.app.data.private)).toBe('primary-only');
  const secondary = await page.evaluate(async () => {
    const result = await window.fixture.secondary();
    return { data: result.other.data, stop: Boolean(result.stop) };
  });
  expect(secondary.data).toEqual({});
  expect(secondary.stop).toBe(true);
});

test('an unmarked legacy bootstrap without a body owner is not consumed', async ({ page }) => {
  await page.route('**/*', async route => {
    if (new URL(route.request().url()).pathname !== '/a') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const html = (await response.text())
      .replace(/ data-yvee-owner="[^"]*"/, '')
      .replace(/<body id="[^"]*"/, '<body')
      .replace(
        /(<script type="application\/json" id="ssr"[^>]*>)[\s\S]*?(<\/script>)/,
        '$1{"private":"ambiguous-legacy"}$2',
      );
    await route.fulfill({ response, body: html });
  });
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  expect(await page.evaluate(() => window.fixture.app.data)).toEqual({});
  const secondary = await page.evaluate(async () => {
    const result = await window.fixture.secondary();
    return { data: result.other.data, stop: Boolean(result.stop) };
  });
  expect(secondary).toEqual({ data: {}, stop: true });
});
