import { test, expect } from '@playwright/test';

test('remote session changes refresh the current session and stale checks cannot clear it', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto('/session-reconciliation');
  await b.goto('/session-reconciliation');
  const call = (page: typeof a, code: string) => page.evaluate(code);
  await expect.poll(() => call(a, '!!window.fixture')).toBe(true);
  await expect.poll(() => call(b, '!!window.fixture')).toBe(true);
  await call(b, 'window.fixture.outcome("invalid")');
  await call(a, 'window.fixture.publish()');
  await expect.poll(() => call(b, 'window.fixture.state().clears')).toBe(1);
  await call(b, 'window.fixture.replace("alice")');
  await call(b, 'window.fixture.delay(true)');
  await call(a, 'window.fixture.publish()');
  await expect.poll(() => call(b, 'window.fixture.state().checks')).toBeGreaterThanOrEqual(2);
  await call(b, 'window.fixture.replace("alice")');
  await call(b, 'window.fixture.outcome("valid")');
  await call(b, 'window.fixture.delay(false)');
  await call(a, 'window.fixture.publish()');
  await call(b, 'window.fixture.release()');
  await expect.poll(() => call(b, 'window.fixture.state().checks')).toBeGreaterThanOrEqual(3);
  expect(await call(b, 'window.fixture.state().identity')).toBe('alice');
  expect(await call(b, 'window.fixture.state().clears')).toBe(1);
  await call(b, 'window.fixture.dispose()');
  const before = await call(b, 'window.fixture.state().checks');
  await call(a, 'window.fixture.publish()');
  await b.waitForTimeout(100);
  expect(await call(b, 'window.fixture.state().checks')).toBe(before);
});

test('focus and visibility coalesce and unavailable preserves the session', async ({ page }) => {
  await page.goto('/session-reconciliation');
  const call = (code: string) => page.evaluate(code);
  await expect.poll(() => call('!!window.fixture')).toBe(true);
  expect(await page.evaluate(() => document.visibilityState)).toBe('visible');
  await call('window.fixture.outcome("unavailable")');
  await call('window.fixture.delay(true)');
  await call('window.dispatchEvent(new Event("focus"))');
  await expect.poll(() => call('window.fixture.state().checks')).toBe(1);
  await call('window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange"))');
  expect(await call('window.fixture.state().checks')).toBe(1);
  await call('window.fixture.delay(false); window.fixture.release()');
  await page.waitForTimeout(100);
  expect(await call('window.fixture.state().identity')).toBe('alice');
  expect(await call('window.fixture.state().clears')).toBe(0);
});

test('server rotation and logout signal checks in another tab', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  const scenario = `rotation-${Date.now()}-${Math.random()}`;
  await a.goto(`/session-reconciliation?scenario=${scenario}`);
  await b.goto(`/session-reconciliation?scenario=${scenario}`);
  await expect.poll(() => a.evaluate('!!window.fixture')).toBe(true);
  await expect.poll(() => b.evaluate('!!window.fixture')).toBe(true);
  const before = Number(await b.evaluate('window.fixture.state().checks'));
  await a.evaluate('window.fixture.serverChange("alice")');
  await expect.poll(async () => Number(await b.evaluate('window.fixture.state().checks'))).toBeGreaterThan(before);
  expect(await b.evaluate('window.fixture.state().identity')).toBe('alice');
  expect(await b.evaluate('window.fixture.state().clears')).toBe(0);
  await a.evaluate('window.fixture.serverChange(null)');
  await expect.poll(() => b.evaluate('window.fixture.state().clears')).toBe(1);
  expect(await b.evaluate('window.fixture.state().identity')).toBeNull();
});

test('blocked storage falls back to focus, while disabled and null sessions do no work', async ({ context }) => {
  const blocked = await context.newPage();
  await blocked.goto('/session-reconciliation?blocked');
  await expect.poll(() => blocked.evaluate('!!window.fixture')).toBe(true);
  await blocked.evaluate('window.fixture.outcome("invalid"); window.dispatchEvent(new Event("focus"))');
  await expect.poll(() => blocked.evaluate('window.fixture.state().clears')).toBe(1);

  const disabled = await context.newPage();
  await disabled.goto('/session-reconciliation?disabled');
  await expect.poll(() => disabled.evaluate('!!window.fixture')).toBe(true);
  await disabled.evaluate('window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange"))');
  const empty = await context.newPage();
  await empty.goto('/session-reconciliation?null');
  await expect.poll(() => empty.evaluate('!!window.fixture')).toBe(true);
  await empty.evaluate('window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange"))');
  await empty.waitForTimeout(100);
  expect(await disabled.evaluate('window.fixture.state().checks')).toBe(0);
  expect(await empty.evaluate('window.fixture.state().checks')).toBe(0);
  expect(await empty.evaluate('window.fixture.state().identity')).toBeNull();
});

test('disposal prevents a queued check from invoking the transport', async ({ page }) => {
  await page.goto('/session-reconciliation');
  await expect.poll(() => page.evaluate('!!window.fixture')).toBe(true);
  await page.evaluate('window.dispatchEvent(new Event("focus")); window.fixture.dispose()');
  await page.waitForTimeout(100);
  expect(await page.evaluate('window.fixture.state().checks')).toBe(0);
});

test('a remote signal starts a fresh check even if the aborted check never settles', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto('/session-reconciliation');
  await b.goto('/session-reconciliation');
  await expect.poll(() => a.evaluate('!!window.fixture')).toBe(true);
  await expect.poll(() => b.evaluate('!!window.fixture')).toBe(true);
  await b.evaluate('window.fixture.delay(true); window.dispatchEvent(new Event("focus"))');
  await expect.poll(() => b.evaluate('window.fixture.state().checks')).toBe(1);
  await b.evaluate('window.fixture.delay(false); window.fixture.outcome("invalid")');
  await a.evaluate('window.fixture.publish()');
  await expect.poll(() => b.evaluate('window.fixture.state().clears')).toBe(1);
  expect(await b.evaluate('window.fixture.state().checks')).toBeGreaterThanOrEqual(2);
});
