import { expect, test } from '@playwright/test';

type CSSSample = { text: string | null; color: string | null };
type CSSProbeWindow = Window & {
  cssLifecycleSamples?: CSSSample[];
  stopCSSLifecycleSamples?: () => void;
};

test('waits for layered route CSS while retaining app CSS through repeated navigation', async ({ page }) => {
  let releaseB!: () => void;
  let requestBStarted!: () => void;
  const bResponseGate = new Promise<void>(resolve => { releaseB = resolve; });
  const bRequestStarted = new Promise<void>(resolve => { requestBStarted = resolve; });
  const cssA = `@layer reset, theme;
    @layer reset { section h1 { color: rgb(0, 0, 255); } }
    @layer theme { h1 { color: rgb(255, 0, 0); } }`;
  const cssB = `@layer reset, theme;
    @layer reset { section h1 { color: rgb(0, 0, 255); } }
    @layer theme { h1 { color: rgb(0, 128, 0); } }`;

  await page.route('**/style/a.css', route => route.fulfill({ contentType: 'text/css', body: cssA }));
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
      target.cssLifecycleSamples!.push({
        text: node?.textContent ?? null,
        color: node ? getComputedStyle(node).color : null,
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

  await page.evaluate(() => {
    void (window as unknown as { fixture: { app: { history: { navigate(path: string): Promise<unknown> } } } }).fixture.app.history.navigate('/a');
  });
  await expect(heading).toHaveText('a');
  await expect.poll(() => heading.evaluate(node => getComputedStyle(node).color)).toBe('rgb(255, 0, 0)');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.evaluate(() => (window as CSSProbeWindow).stopCSSLifecycleSamples?.());

  const samples = await page.evaluate(() => (window as CSSProbeWindow).cssLifecycleSamples ?? []);
  expect(samples.length).toBeGreaterThan(0);
  expect(samples.filter(sample => sample.text === 'a').every(sample => sample.color === 'rgb(255, 0, 0)')).toBe(true);
  expect(samples.filter(sample => sample.text === 'b').length).toBeGreaterThan(0);
  expect(samples.filter(sample => sample.text === 'b').every(sample => sample.color === 'rgb(0, 128, 0)')).toBe(true);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-global-css').trim())).toBe('retained');
});
