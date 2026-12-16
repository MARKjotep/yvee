import { expect, test, type Page, type Route } from '@playwright/test';

type StylesheetPolicy = 'retain' | 'continue';
type Report = { name: string; code: string | undefined; reason: string | undefined; message: string };
type Sample = { text: string | null; title: string; color: string | null };
type ProbeWindow = Window & {
  fixture: {
    app: {
      head(config: { stylesheetFailure: StylesheetPolicy }): void;
      history: { navigate(path: string): unknown };
      loading: { value: boolean };
      url: { value: { path: string; search: string } };
      onError?: (error: unknown) => void;
    };
    leaveControl: { decision: 'stop'; calls: string[] };
    configureAnalyticsRegions(): void;
  };
  requiredCssProbe: { reports: Report[]; shell?: Element; leftCss?: HTMLLinkElement; stop?: () => void; samples: Sample[] };
};

const A = 'rgb(161, 0, 0)', B = 'rgb(0, 128, 0)', C = 'rgb(26, 50, 170)';
const LEFT = 'rgb(10, 30, 90)', RIGHT = 'rgb(20, 120, 60)';
const ERROR = 'YVEE_STYLESHEET_UNAVAILABLE';
const sheet = (page: Page, file: string) => page.locator('head link[rel="stylesheet"][href="/style/' + file + '.css"]');
const navigate = (page: Page, path: string) =>
  page.evaluate(path => { (window as unknown as ProbeWindow).fixture.app.history.navigate(path); }, path);
const reports = (page: Page) => page.evaluate(() => (window as unknown as ProbeWindow).requiredCssProbe.reports);
const appSettled = (page: Page) => expect.poll(() => page.evaluate(() => (window as unknown as ProbeWindow).fixture.app.loading.value)).toBe(false);
const pageErrors = (page: Page) => {
  const messages: string[] = [];
  page.on('pageerror', error => { messages.push(error.message); });
  return messages;
};

async function css(route: Route, selector: string, color: string) {
  await route.fulfill({ body: selector + ' { color: ' + color + '; }', contentType: 'text/css', headers: { 'cache-control': 'no-store' } });
}
async function unavailable(route: Route) {
  await route.fulfill({ status: 503, body: 'Private server fixture detail', contentType: 'text/plain', headers: { 'cache-control': 'no-store' } });
}
function gate() {
  let start!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { start = resolve; });
  const released = new Promise<void>(resolve => { release = resolve; });
  return { start, started, release, released };
}
async function fixture(page: Page, { region = false, policy }: { region?: boolean; policy?: StylesheetPolicy } = {}) {
  await page.route('**/style/a.css', route => css(route, 'h1', A));
  await page.goto('/a');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await routePair(page, 'a', A);
  await page.evaluate(({ region, policy }) => {
    const browser = window as unknown as ProbeWindow;
    browser.requiredCssProbe = { reports: [], samples: [] };
    browser.fixture.app.onError = error => {
      const value = error as { name?: string; code?: string; reason?: string; message?: string };
      browser.requiredCssProbe.reports.push({
        name: value?.name ?? '', code: value?.code, reason: value?.reason, message: value?.message ?? String(error),
      });
    };
    if (policy) browser.fixture.app.head({ stylesheetFailure: policy });
    if (region) browser.fixture.configureAnalyticsRegions();
  }, { region, policy });
}
async function routePair(page: Page, name: string, color: string) {
  const heading = page.getByRole('heading', { name, exact: true });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS('color', color);
  await expect(page).toHaveTitle('Route ' + name);
  await appSettled(page);
}
async function capture(page: Page, selector: string) {
  await page.evaluate(selector => {
    const target = (window as unknown as ProbeWindow).requiredCssProbe;
    const tick = () => {
      const element = document.querySelector(selector);
      target.samples.push({ text: element?.textContent?.trim() ?? null, title: document.title,
        color: element ? getComputedStyle(element).color : null });
      if (target.samples.length < 1500) frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    target.stop = () => cancelAnimationFrame(frame);
  }, selector);
}
function frames(page: Page, count = 3) {
  return page.evaluate(count => new Promise<void>(resolve => {
    const step = () => { if (--count <= 0) resolve(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), count);
}
async function samples(page: Page) {
  return page.evaluate(() => {
    const probe = (window as unknown as ProbeWindow).requiredCssProbe;
    probe.stop?.();
    return probe.samples;
  });
}
async function assertFailure(page: Page, reason: 'error' | 'deadline', timeout = 5000) {
  await expect.poll(() => reports(page), { timeout }).toEqual([{
    name: 'StylesheetLoadError', code: ERROR, reason,
    message: reason === 'error' ? 'A required stylesheet could not be loaded.' : 'A required stylesheet did not load in time.',
  }]);
}

test('default policy retains the route on required CSS 503 and the delayed retry first paints styled', async ({ page }) => {
  const errors = pageErrors(page), retry = gate();
  let fails = true, requests = 0;
  await page.route('**/style/b.css', async route => {
    requests++;
    if (fails) return unavailable(route);
    retry.start();
    await retry.released;
    await css(route, 'h1', B);
  });
  try {
    await fixture(page);
    await capture(page, 'h1');
    await navigate(page, '/b');
    await assertFailure(page, 'error');
    await expect(page).toHaveURL(/\/a$/);
    await routePair(page, 'a', A);
    await expect(sheet(page, 'b')).toHaveCount(0);
    await frames(page);
    const failed = await samples(page);
    expect(failed.length).toBeGreaterThan(1);
    expect(failed.every(sample => sample.text === 'a' && sample.title === 'Route a' && sample.color === A)).toBe(true);
    await page.evaluate(() => { (window as unknown as ProbeWindow).requiredCssProbe.samples = []; });

    fails = false;
    await capture(page, 'h1');
    await navigate(page, '/b');
    await retry.started;
    await frames(page, 6);
    await expect(page.getByRole('heading', { name: 'a', exact: true })).toHaveCSS('color', A);
    await expect(page).toHaveTitle('Route a');
    await expect(sheet(page, 'b')).toHaveAttribute('media', 'not all');
    retry.release();
    await routePair(page, 'b', B);
    await expect(page).toHaveURL(/\/b$/);
    await expect(sheet(page, 'a')).toHaveCount(0);
    await expect(sheet(page, 'b')).toHaveCount(1);
    await frames(page);
    const recovered = await samples(page);
    expect(recovered.some(sample => sample.text === 'a' && sample.color === A)).toBe(true);
    expect(recovered.find(sample => sample.text === 'b')).toEqual({ text: 'b', title: 'Route b', color: B });
    expect((await reports(page)).length).toBe(1);
    expect(requests).toBeGreaterThanOrEqual(2);
    expect(errors).toEqual([]);
  } finally { retry.release(); }
});

test('default policy retains the same-shell Region URL, node and stylesheet on 503, then succeeds on retry', async ({ page }) => {
  const errors = pageErrors(page);
  let fails = true;
  await page.route('**/style/region-right.css', route => fails ? unavailable(route) : css(route, 'body > main > main', RIGHT));
  await fixture(page, { region: true });
  await navigate(page, '/regions?tab=left');
  const shell = page.locator('body > main > main');
  await expect(shell).toHaveText('left region');
  await expect(shell).toHaveCSS('color', LEFT);
  await appSettled(page);
  const title = await page.title();
  await page.evaluate(() => {
    const probe = (window as unknown as ProbeWindow).requiredCssProbe;
    probe.shell = document.querySelector('body > main > main')!;
    probe.leftCss = document.querySelector('head link[href="/style/region-left.css"]')!;
  });
  await capture(page, 'body > main > main');
  await navigate(page, '/regions?tab=right');
  await assertFailure(page, 'error');
  await expect(page).toHaveURL(/\/regions\?tab=left$/);
  await expect(shell).toHaveText('left region');
  await expect(shell).toHaveCSS('color', LEFT);
  await expect(page).toHaveTitle(title);
  await expect(sheet(page, 'region-right')).toHaveCount(0);
  await appSettled(page);
  expect(await page.evaluate(() => {
    const probe = (window as unknown as ProbeWindow).requiredCssProbe;
    return probe.shell === document.querySelector('body > main > main') &&
      probe.leftCss === document.querySelector('head link[href="/style/region-left.css"]');
  })).toBe(true);
  await frames(page);
  const failed = await samples(page);
  expect(failed.length).toBeGreaterThan(0);
  expect(failed.every(sample => sample.text === 'left region' && sample.color === LEFT && sample.title === title)).toBe(true);

  fails = false;
  await navigate(page, '/regions?tab=right');
  await expect(page).toHaveURL(/\/regions\?tab=right$/);
  await expect(shell).toHaveText('right region');
  await expect(shell).toHaveCSS('color', RIGHT);
  await expect(page).toHaveTitle(title);
  await expect(sheet(page, 'region-left')).toHaveCount(0);
  await expect(sheet(page, 'region-right')).toHaveCount(1);
  await appSettled(page);
  expect(await page.evaluate(() => (window as unknown as ProbeWindow).requiredCssProbe.shell === document.querySelector('body > main > main'))).toBe(true);
  expect((await reports(page)).length).toBe(1);
  expect(errors).toEqual([]);
});

for (const region of [false, true]) {
  test(`explicit continue commits the ${region ? 'same-shell Region' : 'route'} after a required CSS 503`, async ({ page }) => {
    const errors = pageErrors(page);
    const path = region ? '/regions?tab=right' : '/b';
    const file = region ? 'region-right' : 'b';
    let failures = 0;
    await page.route('**/style/' + file + '.css', async route => {
      failures++;
      await unavailable(route);
    });
    await fixture(page, { region, policy: 'continue' });
    if (region) {
      await navigate(page, '/regions?tab=left');
      const shell = page.locator('body > main > main');
      await expect(shell).toHaveText('left region');
      await expect(shell).toHaveCSS('color', LEFT);
      await appSettled(page);
    }

    await navigate(page, path);
    await expect(page).toHaveURL(path);
    const visible = region ? page.locator('body > main > main') : page.getByRole('heading', { name: 'b', exact: true });
    await expect(visible).toHaveText(region ? 'right region' : 'b');
    await expect(visible).toBeVisible();
    await expect(visible).not.toHaveCSS('color', region ? RIGHT : B);
    await expect(page).toHaveTitle(region ? 'Route regions' : 'Route b');
    await expect(sheet(page, region ? 'region-left' : 'a')).toHaveCount(0);
    await appSettled(page);
    expect(failures).toBeGreaterThan(0);
    expect(await reports(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('a direct initial route can still hydrate when its required stylesheet returns 503', async ({ page }) => {
  const errors = pageErrors(page);
  let failures = 0;
  await page.route('**/style/b.css', async route => {
    failures++;
    await unavailable(route);
  });
  await page.goto('/b');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await expect(page).toHaveURL('/b');
  const heading = page.getByRole('heading', { name: 'b', exact: true });
  await expect(heading).toBeVisible();
  await expect(heading).not.toHaveCSS('color', B);
  await expect(page).toHaveTitle('Route b');
  await appSettled(page);
  expect(failures).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a real required stylesheet deadline retains the route and ignores the late response', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'One real eight-second browser deadline; ordinary outcomes run in all three engines.');
  const errors = pageErrors(page), hold = gate(), responseDone = gate();
  await page.route('**/style/b.css', async route => {
    hold.start();
    await hold.released;
    try { await css(route, 'h1', B); } catch { /* Browser may already have aborted the removed link. */ }
    finally { responseDone.start(); }
  });
  try {
    await fixture(page);
    await capture(page, 'h1');
    await navigate(page, '/b');
    await hold.started;
    const requested = Date.now();
    await expect(sheet(page, 'b')).toHaveAttribute('media', 'not all');
    await assertFailure(page, 'deadline', 13_000);
    expect(Date.now() - requested).toBeGreaterThanOrEqual(7400);
    await expect(page).toHaveURL(/\/a$/);
    await routePair(page, 'a', A);
    await expect(sheet(page, 'b')).toHaveCount(0);
    hold.release();
    await responseDone.started;
    await frames(page, 8);
    await routePair(page, 'a', A);
    await expect(sheet(page, 'b')).toHaveCount(0);
    expect((await samples(page)).every(sample => sample.text === 'a' && sample.color === A && sample.title === 'Route a')).toBe(true);
    expect((await reports(page)).length).toBe(1);
    expect(errors).toEqual([]);
  } finally { hold.release(); }
});

test('a rapid superseding route cancels a hung required sheet without reporting a stale failure', async ({ page, browserName }) => {
  const errors = pageErrors(page), hold = gate(), responseDone = gate();
  await page.route('**/style/b.css', async route => {
    hold.start();
    await hold.released;
    try { await unavailable(route); } catch { /* Browser may already have aborted the removed link. */ }
    finally { responseDone.start(); }
  });
  await page.route('**/style/c.css', route => css(route, 'h1', C));
  try {
    await fixture(page);
    await capture(page, 'h1');
    await navigate(page, '/b');
    await hold.started;
    await expect(sheet(page, 'b')).toHaveAttribute('media', 'not all');
    await expect(page.getByRole('heading', { name: 'a', exact: true })).toHaveCSS('color', A);
    await navigate(page, '/c');
    await expect(sheet(page, 'b')).toHaveCount(0);
    await expect(sheet(page, 'c')).toHaveCount(1);
    // Firefox queues the next intercepted CSS request behind the held network
    // response, even after the old link is removed. The DOM proves Yvee canceled
    // the old stage and installed the winning link before releasing transport.
    if (browserName === 'firefox') hold.release();
    await routePair(page, 'c', C);
    await expect(page).toHaveURL(/\/c$/);
    hold.release();
    await responseDone.started;
    await frames(page, 8);
    const trace = await samples(page);
    expect(trace.some(sample => sample.text === 'a')).toBe(true);
    expect(trace.some(sample => sample.text === 'c')).toBe(true);
    expect(trace.every(sample => sample.text === 'a' && sample.color === A && sample.title === 'Route a'
      || sample.text === 'c' && sample.color === C && sample.title === 'Route c')).toBe(true);
    await expect(sheet(page, 'b')).toHaveCount(0);
    await expect(sheet(page, 'c')).toHaveCount(1);
    expect(await reports(page)).toEqual([]);
    expect(errors).toEqual([]);
  } finally { hold.release(); }
});

// Firefox can reuse a parsed sheet despite no-store. Give this traversal
// a fresh CSS URL and use that same URL for a real network retry.
async function interceptTraversalSheet(page: Page, file: string, respond: (route: Route) => Promise<void>) {
  const href = '/style/' + file + '.css';
  await page.evaluate(href => {
    const set = HTMLLinkElement.prototype.setAttribute;
    HTMLLinkElement.prototype.setAttribute = function(name, value) {
      if (name === 'href' && value === href) value += '?history=1';
      set.call(this, name, value);
    };
  }, href);
  await page.route('**' + href + '?history=1', respond);
  return page.locator('head link[href="' + href + '?history=1"]');
}

for (const region of [false, true]) {
  for (const direction of ['back', 'forward'] as const) {
    test(`${region ? 'same-shell Region' : 'router'} retains the displayed entry after a failed browser ${direction} and preserves the retry`, async ({ page }) => {
      const errors = pageErrors(page);
      const first = region
        ? { path: '/regions?tab=left', file: 'region-left', text: 'left region', color: LEFT, y: 0 }
        : { path: '/a', file: 'a', text: 'a', color: A, y: 410 };
      const second = region
        ? { path: '/regions?tab=right', file: 'region-right', text: 'right region', color: RIGHT, y: 0 }
        : { path: '/b', file: 'b', text: 'b', color: B, y: 620 };
      const target = direction === 'back' ? first : second;
      const current = direction === 'back' ? second : first;
      const selector = region ? 'body > main > main' : 'h1';
      const view = page.locator(selector);

      async function displayed(entry: typeof first) {
        await expect(page).toHaveURL(entry.path);
        await expect(view).toHaveText(entry.text);
        await expect(view).toHaveCSS('color', entry.color);
        await expect(page).toHaveTitle('Route ' + (region ? 'regions' : entry.text));
        await appSettled(page);
      }
      async function mark(entry: typeof first) {
        await displayed(entry);
        return page.evaluate(({ file, y }) => {
          history.replaceState({ ...history.state, fixtureOwner: file }, '');
          window.scrollTo(0, y);
          return history.state.yveeScrollEntry as string;
        }, entry);
      }

      await fixture(page, { region });
      if (region) await navigate(page, first.path);
      const firstId = await mark(first);
      await navigate(page, second.path);
      const secondId = await mark(second);
      expect(firstId).toBeTruthy();
      expect(secondId).toBeTruthy();
      expect(firstId).not.toBe(secondId);
      const length = await page.evaluate(() => history.length);

      async function confirmed(entry: typeof first) {
        await displayed(entry);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(entry.y);
        expect(await page.evaluate(() => {
          const { path, search } = (window as unknown as ProbeWindow).fixture.app.url.value;
          return { url: path + search, id: history.state.yveeScrollEntry, owner: history.state.fixtureOwner, length: history.length };
        })).toEqual({ url: entry.path, id: entry === first ? firstId : secondId, owner: entry.file, length });
      }

      if (direction === 'forward') await page.goBack();
      await confirmed(current);
      await expect(sheet(page, target.file)).toHaveCount(0);
      const retained = await view.elementHandle();

      let fail = true;
      const retrySheet = await interceptTraversalSheet(page, target.file, route =>
        fail ? unavailable(route) : css(route, selector, target.color));
      const traverse = () => direction === 'back' ? page.goBack() : page.goForward();
      await traverse();
      await assertFailure(page, 'error');
      await confirmed(current);
      await expect(sheet(page, current.file)).toHaveCount(1);
      await expect(retrySheet).toHaveCount(0);
      expect(await view.evaluate((node, previous) => node === previous, retained)).toBe(true);

      // Retrying the same native traversal must reach the original slot, not a new app push.
      fail = false;
      await traverse();
      await confirmed(target);
      await expect(retrySheet).toHaveCount(1);
      await expect(sheet(page, current.file)).toHaveCount(0);
      expect(await reports(page)).toHaveLength(1);
      expect(errors).toEqual([]);
    });
  }
}

test('navigation from onError wins over a failed Forward recovery', async ({ page, browserName }) => {
  const errors = pageErrors(page);
  // Exercise the owned-entry history.go fallback even on browsers with the Navigation API.
  if (browserName === 'chromium') await page.addInitScript(() => {
    Object.defineProperty(window, 'navigation', { value: undefined, configurable: true });
  });
  await page.route('**/style/c.css', route => css(route, 'h1', C));
  await fixture(page);
  await navigate(page, '/b');
  await routePair(page, 'b', B);
  await page.goBack();
  await routePair(page, 'a', A);

  const failed = await interceptTraversalSheet(page, 'b', unavailable);
  const before = await page.evaluate(() => {
    const { app } = (window as unknown as ProbeWindow).fixture;
    const report = app.onError!;
    app.onError = error => {
      report(error);
      app.history.navigate('/c');
    };
    return { id: history.state.yveeScrollEntry, length: history.length };
  });
  await page.goForward();
  await assertFailure(page, 'error');
  await routePair(page, 'c', C);
  await expect(page).toHaveURL('/c');
  await expect(failed).toHaveCount(0);
  // The new push must replace the abandoned forward branch, not grow it.
  await page.goBack();
  await routePair(page, 'a', A);
  await expect(page).toHaveURL('/a');
  expect(await page.evaluate(() => ({ id: history.state.yveeScrollEntry, length: history.length }))).toEqual(before);
  expect(await reports(page)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a denied in-app navigation cannot cancel a pending browser Back', async ({ page }) => {
  const errors = pageErrors(page), hold = gate();
  await fixture(page);
  const first = await page.evaluate(() => history.state.yveeScrollEntry as string);
  await navigate(page, '/leave-a');
  await expect(page).toHaveURL('/leave-a');
  await expect(page.getByRole('heading', { name: 'leave-a', exact: true })).toBeVisible();
  await appSettled(page);
  const second = await page.evaluate(() => ({ entry: history.state.yveeScrollEntry as string, length: history.length }));

  try {
    await interceptTraversalSheet(page, 'a', async route => {
      hold.start();
      await hold.released;
      await css(route, 'h1', A);
    });
    await page.goBack();
    await hold.started;
    await expect(page).toHaveURL('/a');
    await expect(page.getByRole('heading', { name: 'leave-a', exact: true })).toBeVisible();

    await page.evaluate(() => {
      const { app, leaveControl } = (window as unknown as ProbeWindow).fixture;
      leaveControl.decision = 'stop';
      app.history.navigate('/leave-b');
    });
    await expect.poll(() => page.evaluate(() => (window as unknown as ProbeWindow).fixture.leaveControl.calls)).toEqual(['/leave-b']);
    hold.release();
    await routePair(page, 'a', A);
    await expect(page).toHaveURL('/a');
    expect(await page.evaluate(() => ({
      entry: history.state.yveeScrollEntry, length: history.length,
      current: (window as unknown as ProbeWindow).fixture.app.url.value.path,
    }))).toEqual({ entry: first, length: second.length, current: '/a' });

    await page.goForward();
    await expect(page).toHaveURL('/leave-a');
    await expect(page.getByRole('heading', { name: 'leave-a', exact: true })).toBeVisible();
    await appSettled(page);
    expect(await page.evaluate(() => ({ entry: history.state.yveeScrollEntry, length: history.length }))).toEqual(second);
    expect(await reports(page)).toEqual([]);
    expect(errors).toEqual([]);
  } finally { hold.release(); }
});
