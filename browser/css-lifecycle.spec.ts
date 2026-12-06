import { expect, test } from '@playwright/test';

type CSSSample = {
  time: number;
  path: string;
  readyState: DocumentReadyState;
  text: string | null;
  color: string | null;
  stylesheets: Array<{
    href: string;
    disabled: boolean;
    media: string;
    attributes: Array<[string, string]>;
    sheetPresent: boolean;
    cssRulesReadable: boolean;
    cssRuleCount: number | null;
  }>;
};
type CSSProbeWindow = Window & {
  cssLifecycleSamples?: CSSSample[];
  stopCSSLifecycleSamples?: () => void;
};

test('waits for layered route CSS while retaining app CSS through repeated navigation', async ({ page }) => {
  let releaseB!: () => void;
  let requestBStarted!: () => void;
  let releaseSecondA!: () => void;
  let secondARequestStarted!: () => void;
  const bResponseGate = new Promise<void>(resolve => { releaseB = resolve; });
  const bRequestStarted = new Promise<void>(resolve => { requestBStarted = resolve; });
  const secondAResponseGate = new Promise<void>(resolve => { releaseSecondA = resolve; });
  const secondARequest = new Promise<void>(resolve => { secondARequestStarted = resolve; });
  let holdReturnA = false;
  const cssA = `@layer reset, theme;
    @layer reset { section h1 { color: rgb(0, 0, 255); } }
    @layer theme { h1 { color: rgb(255, 0, 0); } }`;
  const cssB = `@layer reset, theme;
    @layer reset { section h1 { color: rgb(0, 0, 255); } }
    @layer theme { h1 { color: rgb(0, 128, 0); } }`;

  await page.route('**/style/a.css*', async route => {
    if (holdReturnA) {
      secondARequestStarted();
      await secondAResponseGate;
    }
    await route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: cssA });
  });
  await page.route('**/style/b.css', async route => {
    requestBStarted();
    await bResponseGate;
    await route.fulfill({ contentType: 'text/css', body: cssB });
  });
  await page.route('**/style/global.css', route => route.fulfill({
    contentType: 'text/css', body: ':root { --app-global-css: retained; }',
  }));

  await page.goto('/a');
  const heading = page.locator('h1');
  await expect(heading).toHaveText('a');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(255, 0, 0)');
  await page.evaluate(() => {
    const globalSheet = document.createElement('link');
    globalSheet.rel = 'stylesheet';
    globalSheet.href = '/style/global.css';
    globalSheet.dataset.assetEvidence = 'app-global';
    document.head.append(globalSheet);
  });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-global-css').trim())).toBe('retained');

  await page.evaluate(() => {
    const target = window as CSSProbeWindow;
    target.cssLifecycleSamples = [];
    let active = true;
    target.stopCSSLifecycleSamples = () => { active = false; };
    const sample = () => requestAnimationFrame(() => {
      const node = document.querySelector('h1');
      const stylesheets = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"], link[rel="preload"][as="style"]'))
        .map(link => {
          let cssRulesReadable = false;
          let cssRuleCount: number | null = null;
          try {
            if (link.sheet) {
              cssRuleCount = link.sheet.cssRules.length;
              cssRulesReadable = true;
            }
          } catch {
            // Keep inaccessible or not-yet-ready sheets distinguishable in the sample.
          }
          return {
            href: link.href,
            disabled: link.disabled,
            media: link.media,
            attributes: Array.from(link.attributes, attribute => [attribute.name, attribute.value] as [string, string]),
            sheetPresent: link.sheet !== null,
            cssRulesReadable,
            cssRuleCount,
          };
        });
      target.cssLifecycleSamples!.push({
        time: performance.now(),
        path: location.pathname,
        readyState: document.readyState,
        text: node?.textContent ?? null,
        color: node ? getComputedStyle(node).color : null,
        stylesheets,
      });
      if (active) sample();
    });
    sample();
  });

  await page.evaluate(() => {
    void (window as unknown as { fixture: { app: { history: { navigate(path: string): Promise<unknown> } } } }).fixture.app.history.navigate('/b');
  });
  await bRequestStarted;
  await expect(heading).toHaveText('a');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(255, 0, 0)');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

  releaseB();
  await expect(heading).toHaveText('b');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  await expect(page.locator('link[data-asset-evidence="app-global"]')).toHaveCount(1);
  await expect(page.locator('link[href="/style/a.css"]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    (window as CSSProbeWindow).cssLifecycleSamples?.some(sample => sample.text === 'b') ?? false,
  )).toBe(true);

  holdReturnA = true;
  // Firefox can reuse its in-memory parsed sheet even when HTTP caching is disabled.
  // Give the return request a distinct URL so its response can be held reliably.
  await page.evaluate(() => {
    const original = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
      if (this instanceof HTMLLinkElement && name === 'href' && value === '/style/a.css') value += '?return=1';
      return original.call(this, name, value);
    };
  });
  await page.evaluate(() => {
    void (window as unknown as { fixture: { app: { history: { navigate(path: string): Promise<unknown> } } } }).fixture.app.history.navigate('/a');
  });
  await secondARequest;
  await expect(page).toHaveURL(/\/b$/);
  await expect(heading).toHaveText('b');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  const stagedA = page.locator('link[href="/style/a.css?return=1"]');
  await expect(stagedA).toHaveAttribute('rel', 'stylesheet');
  await expect(stagedA).toHaveAttribute('media', 'not all');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  releaseSecondA();
  await expect(page).toHaveURL(/\/a$/);
  await expect(heading).toHaveText('a');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(255, 0, 0)');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.evaluate(() => (window as CSSProbeWindow).stopCSSLifecycleSamples?.());

  const samples = await page.evaluate(() => (window as CSSProbeWindow).cssLifecycleSamples ?? []);
  expect(samples.length).toBeGreaterThan(0);
  expect(samples.filter(sample => sample.text === 'a').every(sample => sample.color === 'rgb(255, 0, 0)'), JSON.stringify(samples.filter(sample => sample.text === 'a' && sample.color !== 'rgb(255, 0, 0)'))).toBe(true);
  expect(samples.filter(sample => sample.text === 'b').length).toBeGreaterThan(0);
  const routeBSamples = samples.filter(sample => sample.text === 'b');
  expect(
    routeBSamples.every(sample => sample.color === 'rgb(0, 128, 0)'),
    `Route-B CSS samples (time is performance.now() ms): ${JSON.stringify(routeBSamples)}`,
  ).toBe(true);
  expect(
    routeBSamples.some(sample => sample.path === '/b' && sample.stylesheets.some(sheet =>
      sheet.href.includes('/style/a.css?return=1') && sheet.attributes.some(([name, value]) => name === 'media' && value === 'not all'))),
    `Expected an inert staged A stylesheet while route B remained committed; samples: ${JSON.stringify(routeBSamples)}`,
  ).toBe(true);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-global-css').trim())).toBe('retained');
});
