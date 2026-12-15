import { expect, test, type Page } from '@playwright/test';

type Sample = { route: string; y: number; anchorTop: number | null };
type FixtureWindow = Window & {
  fixture: { app: { loading: { value: boolean } } };
  t926Scroll?: { samples: Sample[]; stop(): void };
};
const A = 't926-a', B = 't926-b', SHORT = 't926-short', LATE = 't926-late';

test.use({ viewport: { width: 390, height: 844 } });

async function openFixture(page: Page) {
  await page.goto(`/${A}`);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await settled(page, A);
}
async function settled(page: Page, route: string) {
  await expect(page.getByRole('heading', { name: route, exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as FixtureWindow).fixture.app.loading.value)).toBe(false);
}
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
async function position(page: Page, y: number) {
  await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y);
  await expect.poll(() => scrollY(page)).toBe(y);
}
function link(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Scroll fixture links' }).getByRole('link', { name, exact: true });
}

async function startTrace(page: Page) {
  await page.evaluate(() => {
    const browser = window as FixtureWindow;
    browser.t926Scroll?.stop();
    const samples: Sample[] = [];
    let active = true;
    function sample() {
      if (!active) return;
      const route = document.querySelector<HTMLElement>('[data-scroll-fixture]')?.dataset.scrollFixture;
      const anchor = document.querySelector<HTMLElement>('#t926-anchor,#t926-late-anchor');
      if (route) samples.push({ route, y: window.scrollY, anchorTop: anchor?.getBoundingClientRect().top ?? null });
      if (samples.length < 240) requestAnimationFrame(sample);
    }
    browser.t926Scroll = { samples, stop: () => { active = false; } };
    requestAnimationFrame(sample);
  });
}
async function endTrace(page: Page) {
  return page.evaluate(() => {
    const trace = (window as FixtureWindow).t926Scroll;
    trace?.stop();
    return trace?.samples ?? [];
  });
}
function first(samples: Sample[], route: string) {
  const sample = samples.find(value => value.route === route);
  expect(sample, `No incoming rAF sample for ${route}: ${JSON.stringify(samples.slice(-12))}`).toBeDefined();
  return sample!;
}
async function traceRoute(page: Page, route: string, y: number, action: () => Promise<unknown>) {
  await startTrace(page);
  await action();
  await settled(page, route);
  await expect.poll(() => scrollY(page)).toBe(y);
  await expect.poll(() => page.evaluate(route => (window as FixtureWindow).t926Scroll?.samples.some(sample => sample.route === route), route)).toBe(true);
  return first(await endTrace(page), route);
}
async function nextFrames(page: Page, count: number) {
  await page.evaluate(count => new Promise<void>(resolve => {
    function frame() { if (--count <= 0) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }), count);
}
async function revealLateAnchor(page: Page) {
  await page.evaluate(() => {
    const marker = document.createElement('p');
    marker.id = 't926-late-anchor';
    marker.style.scrollMarginTop = '24px';
    marker.textContent = 'Late section';
    document.querySelector('[data-scroll-tail]')!.before(marker);
  });
}
async function anchorTop(page: Page, id = '#t926-late-anchor') {
  return page.locator(id).evaluate(anchor => Math.round(anchor.getBoundingClientRect().top));
}

test('incoming tall view already has the new scroll on click, Back and Forward', async ({ page }) => {
  await openFixture(page);
  await position(page, 570);
  const pushed = await traceRoute(page, B, 0, () => link(page, 'B').click());
  await position(page, 730);
  const back = await traceRoute(page, A, 570, () => page.goBack());
  const forward = await traceRoute(page, B, 730, () => page.goForward());
  const short = await traceRoute(page, SHORT, 0, () => link(page, 'Short').click());
  const backFromShort = await traceRoute(page, B, 730, () => page.goBack());
  expect({ pushed: pushed.y, back: back.y, forward: forward.y, short: short.y, backFromShort: backFromShort.y })
    .toEqual({ pushed: 0, back: 570, forward: 730, short: 0, backFromShort: 730 });
});

test('reachable cross-route hash is correctly placed on the first frame with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFixture(page);
  await page.addStyleTag({ content: 'html { scroll-behavior: smooth; }' });
  await position(page, 565);
  await startTrace(page);
  await link(page, 'Hash').click();
  await settled(page, B);
  await expect(page).toHaveURL(/\/t926-b#t926-anchor$/);
  await expect.poll(() => anchorTop(page, '#t926-anchor')).toBe(24);
  await expect.poll(() => page.evaluate(() => (window as FixtureWindow).t926Scroll?.samples.some(sample => sample.route === 't926-b'))).toBe(true);
  expect(Math.round(first(await endTrace(page), B).anchorTop ?? -1)).toBe(24);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('smooth');
});

test('superseded uncommitted route never scrolls the old or winning view', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requestStarted = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/t926-navigation-gate', async route => {
    started();
    await gate;
    // The winning route may abort the pending loader's request.
    await route.fulfill({ body: 'released' }).catch(() => {});
  });
  try {
    await openFixture(page);
    await position(page, 650);
    await link(page, 'Stalled').click();
    await requestStarted;
    await expect(page.getByRole('heading', { name: A, exact: true })).toBeVisible();
    expect(await scrollY(page)).toBe(650);
    await startTrace(page);
    await link(page, 'B').click();
    await settled(page, B);
    await expect.poll(() => scrollY(page)).toBe(0);
    await position(page, 440);
    release();
    await nextFrames(page, 12);
    expect(await scrollY(page)).toBe(440);
    expect((await endTrace(page)).some(sample => sample.route === 't926-stalled')).toBe(false);
  } finally {
    release();
  }
});

test('a briefly late hash can settle when the visitor has not scrolled', async ({ page }) => {
  await openFixture(page);
  await position(page, 645);
  await link(page, 'Late hash').click();
  await expect(page.getByRole('heading', { name: LATE, exact: true })).toBeVisible();
  await nextFrames(page, 7);
  await revealLateAnchor(page);
  await expect.poll(() => anchorTop(page)).toBe(24);
});

test('trusted wheel input cancels the pending late-hash correction', async ({ page }) => {
  await openFixture(page);
  await link(page, 'Late hash').click();
  await expect(page.getByRole('heading', { name: LATE, exact: true })).toBeVisible();
  await page.mouse.move(160, 240);
  await page.mouse.wheel(0, 450);
  await expect.poll(() => scrollY(page)).toBeGreaterThan(100);
  await revealLateAnchor(page);
  await nextFrames(page, 16);
  expect(await anchorTop(page)).toBeGreaterThan(300);
  expect(await scrollY(page)).toBeGreaterThan(100);
});


test('a failed body bind rolls back the previous route and its scroll', async ({ page }) => {
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requestStarted = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/t926-binding-gate', async route => {
    started();
    await gate;
    await route.fulfill({ body: 'rejected' });
  });
  try {
    await openFixture(page);
    await position(page, 625);
    await link(page, 'Failed').click();
    await requestStarted;
    await expect(page.getByRole('heading', { name: 't926-bind-failure', exact: true })).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(0);
    await startTrace(page);
    release();
    await settled(page, A);
    await expect.poll(() => scrollY(page)).toBe(625);
    await expect.poll(() => page.evaluate(() => (window as FixtureWindow).t926Scroll?.samples.some(sample => sample.route === 't926-a'))).toBe(true);
    expect(first(await endTrace(page), A).y).toBe(625);
  } finally {
    release();
  }
});

test('a history offset beyond the initial short page restores after its content grows', async ({ page }) => {
  await page.goto('/t926-variable');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  await settled(page, 't926-variable');
  await position(page, 692);
  await link(page, 'B').click();
  await settled(page, B);
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.evaluate(() => { document.documentElement.dataset.t926Short = 'yes'; });
  await page.goBack();
  await settled(page, 't926-variable');
  expect(await scrollY(page)).toBe(0);
  await nextFrames(page, 7);
  await page.evaluate(() => {
    const growth = document.createElement('div');
    growth.style.height = '2800px';
    document.querySelector('[data-scroll-fixture="t926-variable"]')!.append(growth);
  });
  await expect.poll(() => scrollY(page)).toBe(692);
});
