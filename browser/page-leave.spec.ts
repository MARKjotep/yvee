import { test, expect } from '@playwright/test';

test('a mounted link denial preserves the draft and history; allow commits once', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.locator('#draft').fill('unfinished');
  const before = await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length, title: document.title }));
  await page.evaluate(() => { (window as any).fixture.leaveControl.decision = 'stop'; });
  await page.getByRole('link', { name: 'Leave', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  expect(await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length, title: document.title }))).toEqual(before);
  await expect(page.locator('#draft')).toHaveValue('unfinished');
  await page.evaluate(() => { (window as any).fixture.leaveControl.decision = 'allow'; });
  await page.getByRole('link', { name: 'Leave', exact: true }).click();
  await expect(page.locator('h1').first()).toHaveText('leave-b');
  await expect(page).toHaveURL(/\/leave-b$/);
  expect(await page.evaluate(() => history.length)).toBe(before.length + 1);
});

test('a stale leave decision is aborted by a newer same-page request', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'pending'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await page.evaluate(() => { const f = (window as any).fixture; f.app.history.navigate('/leave-a'); f.leaveControl.release('allow'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.signals[0].aborted)).toBe(true);
  await expect(page.locator('h1').first()).toHaveText('leave-a');
  await expect(page).toHaveURL(/\/leave-a$/);
});

test('a redirect rechecks departure for the redirected full route', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'redirect'; f.app.history.navigate('/leave-b'); });
  await expect(page.locator('h1').first()).toHaveText('leave-c');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.calls)).toEqual(['/leave-b', '/leave-c']);
});

test('destination denial, failed binding and failed history write preserve the committed route', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.locator('#draft').fill('unfinished');
  const before = await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length, title: document.title }));
  for (const path of ['/leave-stop', '/leave-throw', '/badcommit']) {
    const errors = await page.evaluate(() => (window as any).fixture.routeErrors.length);
    await page.evaluate(path => (window as any).fixture.app.history.navigate(path), path);
    if (path === '/leave-stop') await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
    else await expect.poll(() => page.evaluate(() => (window as any).fixture.routeErrors.length)).toBeGreaterThan(errors);
    await expect.poll(() => page.evaluate(() => (window as any).fixture.app.loading.value)).toBe(false);
    expect(await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length, title: document.title }))).toEqual(before);
    await expect(page.locator('#draft')).toHaveValue('unfinished');
  }
  await page.evaluate(() => {
    const original = history.pushState;
    history.pushState = () => { history.pushState = original; throw new Error('history write failed'); };
    (window as any).fixture.app.history.navigate('/leave-b');
  });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.routeErrors.some((error: string) => error.includes('history write failed')))).toBe(true);
  expect(await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length, title: document.title }))).toEqual(before);
  await expect(page.locator('#draft')).toHaveValue('unfinished');
});

test('direct URL state denial restores the committed URL without changing history', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => {
    const f = (window as any).fixture;
    f.leaveControl.decision = 'stop';
    f.app.url.value = { path: '/leave-b', search: '', hash: '', params: new URLSearchParams() };
  });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).fixture.app.url.value.path)).toBe('/leave-a');
  await expect(page).toHaveURL(/\/leave-a$/);
  await expect(page.locator('h1').first()).toHaveText('leave-a');
});

test('direct URL-state allow changes the page without writing browser history', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const before = await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length }));
  await page.evaluate(() => { (window as any).fixture.app.url.value = { path: '/leave-b', search: '', hash: '', params: new URLSearchParams() }; });
  await expect(page.locator('h1').first()).toHaveText('leave-b');
  expect(await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length }))).toEqual(before);
  expect(await page.evaluate(() => (window as any).fixture.app.url.value.path)).toBe('/leave-b');
});

test('Back to a foreign entry cancels a pending leave decision and uses pop flow', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { history.replaceState({ foreign: true }, '', '/foreign'); history.pushState({ foreign: 'second' }, '', '/leave-a'); });
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'pending'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await page.goBack();
  await expect(page.locator('h1').first()).toHaveText('foreign');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.signals[0].aborted)).toBe(true);
  await page.evaluate(() => (window as any).fixture.leaveControl.release('allow'));
  await expect(page).toHaveURL(/\/foreign$/);
  await page.goForward();
  await expect(page.locator('h1').first()).toHaveText('leave-a');
});

test('disabled history still honors departure and does not change the address', async ({ page }) => {
  await page.goto('/leave-a?history-disabled');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'stop'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await expect(page.locator('h1').first()).toHaveText('leave-a');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'allow'; f.app.history.navigate('/leave-b'); });
  await expect(page.locator('h1').first()).toHaveText('leave-b');
  await expect(page).toHaveURL(/\/leave-a\?history-disabled$/);
});

test('a rejected hook and redirect loop leave the route untouched', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const before = await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length }));
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'throw'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.routeErrors.filter((x: string) => x.includes('leave rejected')).length)).toBe(1);
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'loop'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.routeErrors.some((x: string) => x.includes('redirect limit')))).toBe(true);
  expect(await page.evaluate(() => ({ href: location.href, state: history.state, length: history.length }))).toEqual(before);
  await expect(page.locator('h1').first()).toHaveText('leave-a');
});

test('a navigation requested by the hook supersedes its own decision', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'reentrant'; f.app.history.navigate('/leave-b'); });
  await expect(page.locator('h1').first()).toHaveText('leave-c');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.signals[0].aborted)).toBe(true);
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.calls)).toEqual(['/leave-b', '/leave-c']);
});

test('Back to an app entry cancels a pending departure and Forward follows pop flow', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => (window as any).fixture.app.history.navigate('/leave-a'));
  await expect(page.locator('h1').first()).toHaveText('leave-a');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'pending'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await page.goBack();
  await expect(page.locator('h1').first()).toHaveText('a');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.signals[0].aborted)).toBe(true);
  await page.evaluate(() => (window as any).fixture.leaveControl.release('allow'));
  await page.goForward();
  await expect(page.locator('h1').first()).toHaveText('leave-a');
});

test('synchronous history reentry waits for the accepted route before navigating', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => {
    const f = (window as any).fixture;
    const original = history.pushState;
    history.pushState = function (...args) {
      history.pushState = original;
      f.app.history.navigate('/leave-c');
      return original.apply(this, args);
    };
    f.app.history.navigate('/leave-b');
  });
  await expect(page.locator('h1').first()).toHaveText('leave-c');
  await expect(page).toHaveURL(/\/leave-c$/);
  expect(await page.evaluate(() => (window as any).fixture.analyticsEvents.map((e: any) => e.pathname))).toEqual(['/leave-a', '/leave-b', '/leave-c']);
});

test('navigation from an abort listener wins over the request that caused cancellation', async ({ page }) => {
  await page.goto('/leave-a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'pending'; f.leaveControl.onAbortNavigate = '/leave-c'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await page.evaluate(() => (window as any).fixture.app.history.navigate('/leave-d'));
  await expect(page.locator('h1').first()).toHaveText('leave-c');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.calls)).toEqual(['/leave-b', '/leave-c']);
});

test('Back wins when aborting a pending leave decision synchronously requests navigation', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await page.evaluate(() => (window as any).fixture.app.history.navigate('/leave-a'));
  await expect(page.locator('h1').first()).toHaveText('leave-a');
  await page.evaluate(() => { const f = (window as any).fixture; f.leaveControl.decision = 'pending'; f.leaveControl.onAbortNavigate = '/leave-c'; f.app.history.navigate('/leave-b'); });
  await expect.poll(() => page.evaluate(() => (window as any).fixture.leaveControl.calls.length)).toBe(1);
  await page.goBack();
  await expect(page.locator('h1').first()).toHaveText('a');
  await expect(page).toHaveURL(/\/a$/);
  expect(await page.evaluate(() => (window as any).fixture.app.url.value.path)).toBe('/a');
  expect(await page.evaluate(() => (window as any).fixture.leaveControl.signals[0].aborted)).toBe(true);
});
