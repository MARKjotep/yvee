import { expect, test, type Page } from '@playwright/test';

type RoutePairStyle = { href: string; media: string; disabled: boolean; node: number; sheet: number | null };
type RoutePairSample = { phase: string; body: string | null; title: string; description: string | null; stylesheet: string | null; styles: RoutePairStyle[]; color: string };
type RoutePairWindow = Window & { routePairSamples?: RoutePairSample[]; routePairPhase?: string; routePairBeforeFailure?: RoutePairSample; stopRoutePairSamples?: () => void };

declare global {
  interface Window {
    fixture: {
      app: {
        history: { navigate(path: string): unknown };
        loading: { value: boolean };
        onError?: (error: unknown) => void;
      };
    };
  }
}

async function settle(page: Page, route: string) {
  await expect(page.locator('h1')).toHaveText(route);
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
}

test('samples a paired route body and head and restores the pair after a failed binding', async ({ page }) => {
  let releaseBadReady!: () => void;
  let badReadyStarted!: () => void;
  const badReadyGate = new Promise<void>(resolve => { releaseBadReady = resolve; });
  const badReadyRequest = new Promise<void>(resolve => { badReadyStarted = resolve; });
  let releaseB!: () => void;
  let requestB!: () => void;
  const bGate = new Promise<void>(resolve => { releaseB = resolve; });
  const bStarted = new Promise<void>(resolve => { requestB = resolve; });
  const styleRequests = new Map<string, number>();
  let aRequestCount = 0;
  let releaseStalledA!: () => void;
  let stallA = false;
  const stalledA = new Promise<void>(resolve => { releaseStalledA = resolve; });
  await page.route('**/ready-gate', async route => {
    badReadyStarted();
    await badReadyGate;
    return route.fulfill({ body: 'released' });
  });
  await page.route('**/style/a.css', async route => {
    aRequestCount++;
    if (stallA) await stalledA;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'body { margin: 8px } h1 { color: rgb(161, 0, 0); }' });
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/style/')) styleRequests.set(url.pathname, (styleRequests.get(url.pathname) ?? 0) + 1);
  });
  await page.route('**/style/b.css', async route => {
    requestB();
    await bGate;
    await route.fulfill({ contentType: 'text/css', body: 'h1 { color: rgb(0, 128, 0); }' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => {
    const target = window as RoutePairWindow;
    target.routePairSamples = [];
    target.routePairPhase = 'pending-b';
    const identities = new WeakMap<object, number>();
    let nextIdentity = 1;
    const identity = (value: object) => {
      let id = identities.get(value);
      if (id === undefined) { id = nextIdentity++; identities.set(value, id); }
      return id;
    };
    let active = true;
    target.stopRoutePairSamples = () => { active = false; };
    const takeSample = (phase = target.routePairPhase ?? 'unlabeled'): RoutePairSample => {
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
      const styles = links.map(link => ({
        href: link.getAttribute('href') ?? '',
        media: link.sheet?.media.mediaText ?? link.getAttribute('media') ?? '',
        disabled: link.sheet?.disabled ?? link.hasAttribute('disabled'),
        node: identity(link),
        sheet: link.sheet ? identity(link.sheet) : null,
      }));
      const effective = links.find(link => link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all');
      return {
        phase,
        body: document.querySelector('h1')?.textContent ?? null,
        title: document.title,
        description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? null,
        stylesheet: effective?.getAttribute('href') ?? null,
        styles,
        color: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')!).color : '',
      };
    };
    const sample = () => requestAnimationFrame(() => {
      target.routePairSamples!.push(takeSample());
      if (active) sample();
    });
    sample();
  });

  await page.evaluate(() => window.fixture.app.history.navigate('/b'));
  await bStarted;
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page).toHaveTitle('Route a');
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(161, 0, 0)');
  releaseB();
  await settle(page, 'b');
  await page.evaluate(() => { (window as RoutePairWindow).routePairPhase = 'committed-b'; });
  const waitForCommittedSample = (name: string) => page.waitForFunction(route =>
    (window as RoutePairWindow).routePairSamples?.some(sample => sample.phase === `committed-${route}` && sample.body === route), name);
  // Loading can settle before the next rAF now. Observe the intended body
  // with its CSS before immediately replacing that phase with the next one.
  await waitForCommittedSample('b');

  for (const route of ['c', 'a', 'b', 'a']) {
    await page.evaluate(route => { (window as RoutePairWindow).routePairPhase = `committed-${route}`; }, route);
    await page.evaluate(path => window.fixture.app.history.navigate(path), `/${route}`);
    await settle(page, route);
    await waitForCommittedSample(route);
  }

  const aRequestsBeforeFailure = aRequestCount;
  stallA = true;
  await page.evaluate(() => {
    const target = window as RoutePairWindow;
    target.routePairPhase = 'pending-failed-candidate';
    let nextIdentity = 1;
    Object.assign(target, { routePairBeforeFailure: undefined });
    // The sampler's IDs are page-local; compare exact node/sheet IDs through a stable expando.
    const saved = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(link => link.getAttribute('href') === '/style/a.css')!;
    const id = (value: object) => {
      const key = Symbol.for('yvee.routePairIdentity');
      const item = value as Record<PropertyKey, unknown>;
      if (!item[key]) item[key] = nextIdentity++;
      return item[key] as number;
    };
    const styles = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(link => ({ href: link.getAttribute('href') ?? '', media: link.sheet?.media.mediaText ?? '', disabled: link.sheet?.disabled ?? false, node: id(link), sheet: link.sheet ? id(link.sheet) : null }));
    target.routePairBeforeFailure = { phase: 'before-failure', body: 'a', title: document.title, description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? null, stylesheet: '/style/a.css', styles, color: getComputedStyle(document.querySelector('h1')!).color };
    const errors: unknown[] = [];
    window.fixture.app.onError = error => errors.push(error);
    Object.assign(window, { routeCommitErrors: errors });
    window.fixture.app.history.navigate('/badready');
  });
  await badReadyRequest;
  await expect(page.locator('h1')).toHaveText('badready');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  releaseBadReady();
  await expect.poll(() => page.evaluate(() => (window as unknown as { routeCommitErrors: unknown[] }).routeCommitErrors.length)).toBe(1);
  await settle(page, 'a');
  await page.evaluate(() => { (window as RoutePairWindow).routePairPhase = 'rollback-a'; });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const rollbackIdentity = await page.evaluate(() => {
    const target = window as RoutePairWindow;
    const key = Symbol.for('yvee.routePairIdentity');
    const id = (value: object) => (value as Record<PropertyKey, unknown>)[key];
    const link = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(item => item.getAttribute('href') === '/style/a.css')!;
    return { node: id(link), sheet: link.sheet ? id(link.sheet) : null, active: !!link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all', before: target.routePairBeforeFailure };
  });
  releaseStalledA();
  await page.evaluate(() => (window as RoutePairWindow).stopRoutePairSamples?.());

  const samples = await page.evaluate(() => (window as RoutePairWindow).routePairSamples ?? []);
  expect(samples.length).toBeGreaterThan(0);
  expect(new Set(samples.map(sample => sample.body).filter(Boolean))).toEqual(new Set(['a', 'b', 'c', 'badready']));
  expect(samples.some(sample => sample.phase === 'pending-b' && sample.body === 'a')).toBe(true);
  expect(samples.some(sample => sample.phase === 'committed-b' && sample.body === 'b')).toBe(true);
  expect(samples.some(sample => sample.phase === 'committed-c' && sample.body === 'c')).toBe(true);
  expect(samples.some(sample => sample.phase === 'pending-failed-candidate' && sample.body === 'badready')).toBe(true);
  expect(samples.some(sample => sample.phase === 'rollback-a' && sample.body === 'a')).toBe(true);
  expect(samples.filter(sample => sample.body !== null).every(sample =>
    sample.title === `Route ${sample.body}` &&
    sample.description === sample.body &&
    sample.stylesheet === `/style/${sample.body}.css` &&
    sample.styles.filter(style => !style.disabled && style.media !== 'not all').map(style => style.href).join(',') === `/style/${sample.body}.css` &&
    sample.color === ({ a: 'rgb(161, 0, 0)', b: 'rgb(0, 128, 0)', c: 'rgb(0, 0, 161)', badready: 'rgb(0, 0, 0)' } as Record<string, string>)[sample.body!]), JSON.stringify(samples)).toBe(true);
  await expect(page).toHaveTitle('Route a');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'a');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute('href', '/style/a.css');
  expect(rollbackIdentity.active).toBe(true);
  expect(rollbackIdentity.node).toBe(rollbackIdentity.before?.styles.find(style => style.href === '/style/a.css')?.node);
  expect(rollbackIdentity.sheet).toBe(rollbackIdentity.before?.styles.find(style => style.href === '/style/a.css')?.sheet);
  expect(aRequestCount).toBe(aRequestsBeforeFailure);
  expect(styleRequests.get('/style/a.css')).toBe(aRequestsBeforeFailure);
});

test('late outgoing stylesheet changes remain parked through failed bind and supersession', async ({ page, browserName }) => {
  type Gate = { started: Promise<void>; start(): void; wait: Promise<void>; release(): void };
  const makeGate = (): Gate => {
    let start!: () => void;
    let release!: () => void;
    return {
      started: new Promise<void>(resolve => { start = resolve; }),
      start: () => start(),
      wait: new Promise<void>(resolve => { release = resolve; }),
      release: () => release(),
    };
  };
  const gates: Gate[] = [];
  await page.route('**/ready-gate', async route => {
    const gate = gates.shift();
    if (!gate) return route.continue();
    gate.start();
    await gate.wait;
    return route.fulfill({ body: 'released' });
  });
  const lateGates = new Map<string, Gate>();
  for (const name of ['a-late', 'a-superlate']) {
    const gate = makeGate();
    lateGates.set(name, gate);
    await page.route(`**/style/${name}.css`, async route => {
      gate.start();
      await gate.wait;
      return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(161, 0, 0); }' });
    });
  }

  await page.goto('/a');
  await settle(page, 'a');
  // Firefox can serialize a new stylesheet request behind the intentionally
  // held outgoing CSS. Warm the replacement without applying it to the view
  // so the candidate can bind before we release the old request.
  if (browserName === 'firefox') await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.media = 'not all';
    link.href = '/style/slowready.css';
    link.onload = () => { link.remove(); resolve(); };
    link.onerror = () => { link.remove(); reject(new Error('Failed to warm the replacement stylesheet.')); };
    document.head.append(link);
  }));
  await page.evaluate(() => {
    const errors: unknown[] = [];
    window.fixture.app.onError = error => errors.push(error);
    Object.assign(window, { routeCommitErrors: errors });
  });
  const failGate = makeGate();
  gates.push(failGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowreadybad'));
  await failGate.started;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');

  const outgoing = await page.locator('link[rel="stylesheet"][href="/style/a.css"]').evaluate(node => {
    const key = Symbol.for('yvee.lateStyleNode');
    const item = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    item[key] = 17;
    return { node: item[key], sheet: item.sheet };
  });
  await page.locator('link[rel="stylesheet"][href="/style/a.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    link.media = 'screen';
    link.href = '/style/a-late.css';
  });
  await lateGates.get('a-late')!.started;
  expect(await page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  lateGates.get('a-late')!.release();
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe('rgb(0, 128, 0)');
  failGate.release();
  await expect.poll(() => page.evaluate(() => (window as unknown as { routeCommitErrors: unknown[] }).routeCommitErrors.length)).toBe(1);
  await settle(page, 'a');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  const restored = await page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    return {
      node: link[Symbol.for('yvee.lateStyleNode')],
      sameNode: link[Symbol.for('yvee.lateStyleNode')] === 17,
      media: link.sheet?.media.mediaText,
      disabled: link.sheet?.disabled,
      href: link.sheet?.href,
      connected: link.isConnected,
    };
  });
  expect(restored).toEqual({ node: 17, sameNode: true, media: 'screen', disabled: false, href: expect.stringContaining('/style/a-late.css'), connected: true });

  const supersededGate = makeGate();
  gates.push(supersededGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowreadybad'));
  await supersededGate.started;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await page.locator('link[rel="stylesheet"][href="/style/a-late.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    link.media = 'print';
    link.href = '/style/a-superlate.css';
  });
  await lateGates.get('a-superlate')!.started;
  const committedGate = makeGate();
  gates.push(committedGate);
  await page.evaluate(() => window.fixture.app.history.navigate('/slowready'));
  await committedGate.started;
  await expect(page.locator('h1')).toHaveText('slowready');
  lateGates.get('a-superlate')!.release();
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/a-superlate.css"]').evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
  supersededGate.release();
  committedGate.release();
  await settle(page, 'slowready');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
});

test('a replacement sheet loaded just before cutover parks and rolls back through CSSOM', async ({ page }) => {
  let releaseCandidateCss!: () => void;
  let candidateCssRequested!: () => void;
  const candidateCssGate = new Promise<void>(resolve => { releaseCandidateCss = resolve; });
  const candidateCssStarted = new Promise<void>(resolve => { candidateCssRequested = resolve; });
  let releaseReady!: () => void;
  let readyRequested!: () => void;
  const readyGate = new Promise<void>(resolve => { releaseReady = resolve; });
  const readyStarted = new Promise<void>(resolve => { readyRequested = resolve; });
  let replacementRequests = 0;
  await page.route('**/style/a-before-suspend.css', route => {
    replacementRequests++;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(161, 0, 0); }' });
  });
  await page.route('**/style/slowreadybad.css', async route => {
    candidateCssRequested();
    await candidateCssGate;
    return route.fulfill({ contentType: 'text/css', body: 'h1 { color: rgb(0, 128, 0); }' });
  });
  await page.route('**/ready-gate', async route => {
    readyRequested();
    await readyGate;
    return route.fulfill({ body: 'released' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="/style/a.css"]')!;
    link.media = 'screen';
    link.href = '/style/a-before-suspend.css';
    window.fixture.app.history.navigate('/slowreadybad');
  });
  await candidateCssStarted;
  const replacement = page.locator('link[rel="stylesheet"][href="/style/a-before-suspend.css"]');
  await expect.poll(() => replacement.evaluate(node => !!(node as HTMLLinkElement).sheet)).toBe(true);
  await replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    Object.assign(window, { preSuspendSheet: { node: link, sheet: link.sheet } });
  });
  releaseCandidateCss();
  await readyStarted;
  await expect(page.locator('h1')).toHaveText('slowreadybad');
  await expect.poll(() => replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    return !!link.sheet && link.sheet.disabled && link.sheet.media.mediaText === 'not all';
  })).toBe(true);
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 128, 0)');
  releaseReady();
  await expect(page.locator('h1')).toHaveText('a');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  const restored = await replacement.evaluate(node => {
    const link = node as HTMLLinkElement;
    const prior = (window as unknown as { preSuspendSheet: { node: HTMLLinkElement; sheet: CSSStyleSheet } }).preSuspendSheet;
    return {
      sameNode: link === prior.node,
      sameSheet: link.sheet === prior.sheet,
      media: link.sheet?.media.mediaText,
      disabled: link.sheet?.disabled,
    };
  });
  expect(restored).toEqual({ sameNode: true, sameSheet: true, media: 'screen', disabled: false });
  expect(replacementRequests).toBe(1);
});

test('failed SSR hydration restores the connected root stylesheet without moving it', async ({ page }) => {
  let releaseClient!: () => void;
  let clientRequested!: () => void;
  const clientGate = new Promise<void>(resolve => { releaseClient = resolve; });
  const clientStarted = new Promise<void>(resolve => { clientRequested = resolve; });
  let stylesheetRequests = 0;
  await page.route('**/client.js', async route => {
    clientRequested();
    await clientGate;
    return route.continue();
  });
  await page.route('**/style/badready.css', route => {
    stylesheetRequests++;
    return route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'h1 { color: rgb(4, 5, 6); }' });
  });
  const pageError = page.waitForEvent('pageerror');
  await page.goto('/badready', { waitUntil: 'commit' });
  await clientStarted;
  await expect.poll(() => page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => !!(node as HTMLLinkElement).sheet)).toBe(true);
  const before = await page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    const key = Symbol.for('yvee.ssrRootStyle');
    link[key] = 23;
    (link.sheet as unknown as Record<PropertyKey, unknown>)[key] = 29;
    return { node: link[key], sheet: (link.sheet as unknown as Record<PropertyKey, unknown>)[key] };
  });
  const requestsBeforeClient = stylesheetRequests;
  releaseClient();
  await pageError;
  const after = await page.locator('link[rel="stylesheet"][href="/style/badready.css"]').evaluate(node => {
    const link = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    return {
      node: link[Symbol.for('yvee.ssrRootStyle')],
      sheet: (link.sheet as unknown as Record<PropertyKey, unknown> | null)?.[Symbol.for('yvee.ssrRootStyle')],
      connected: link.isConnected,
      disabled: link.sheet?.disabled,
      media: link.sheet?.media.mediaText,
    };
  });
  expect(after).toEqual({ node: before.node, sheet: before.sheet, connected: true, disabled: false, media: '' });
  // The client stages one same-URL candidate stylesheet; restoration must not
  // cause a third no-store request by moving the still-connected SSR link.
  expect(stylesheetRequests - requestsBeforeClient).toBeLessThanOrEqual(1);
});

test('authored conditional, empty, and opaque stylesheets remain usable at route cutover', async ({ page }) => {
  await page.route('https://opaque.example.test/route.css', route => route.fulfill({
    contentType: 'text/css',
    body: 'h1 { color: rgb(20, 140, 90); }',
  }));
  await page.goto('/a');
  await settle(page, 'a');

  const samples: Array<{ route: string; color: string; sheets: Array<{ href: string; media: string; disabled: boolean; rulesReadable: boolean | null; ruleCount: number | null }> }> = [];
  for (const route of ['matrix-conditional', 'matrix-empty', 'matrix-opaque']) {
    await page.evaluate(path => window.fixture.app.history.navigate(`/${path}`), route);
    await settle(page, route);
    if (route === 'matrix-conditional' || route === 'matrix-opaque') {
      const color = route === 'matrix-conditional' ? 'rgb(40, 80, 180)' : 'rgb(20, 140, 90)';
      await expect.poll(() => page.locator('h1').evaluate(node => getComputedStyle(node).color)).toBe(color);
    }
    samples.push(await page.evaluate(() => ({
      route: document.querySelector('h1')?.textContent ?? '',
      color: getComputedStyle(document.querySelector('h1')!).color,
      sheets: Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(link => {
        let rulesReadable: boolean | null = null;
        let ruleCount: number | null = null;
        if (link.href.startsWith('https://opaque.example.test/')) {
          try { void link.sheet?.cssRules.length; rulesReadable = true; }
          catch { rulesReadable = false; }
        }
        if (link.href.endsWith('/style/matrix-empty.css')) ruleCount = link.sheet?.cssRules.length ?? null;
        return { href: link.getAttribute('href') ?? '', media: link.sheet?.media.mediaText ?? '', disabled: link.sheet?.disabled ?? false, rulesReadable, ruleCount };
      }),
    })));
  }

  expect(samples[0]?.sheets.some(sheet => sheet.href.endsWith('/style/matrix-conditional.css') && sheet.media === '(min-width: 0px)' && !sheet.disabled)).toBe(true);
  expect(samples[1]?.sheets.some(sheet => sheet.href.endsWith('/style/matrix-empty.css') && !sheet.disabled && sheet.ruleCount === 0)).toBe(true);
  expect(samples[2]?.sheets.some(sheet => sheet.href === 'https://opaque.example.test/route.css' && !sheet.disabled && sheet.rulesReadable === false)).toBe(true);
  expect(samples.map(sample => sample.route)).toEqual(['matrix-conditional', 'matrix-empty', 'matrix-opaque']);
});

test('nested mount CSS stays owned through a gated cutover and failed-bind rollback', async ({ page }) => {
  let releaseCss!: () => void;
  let cssStarted!: () => void;
  const cssGate = new Promise<void>(resolve => { releaseCss = resolve; });
  const cssRequest = new Promise<void>(resolve => { cssStarted = resolve; });
  let releaseReady!: () => void;
  let readyStarted!: () => void;
  const readyGate = new Promise<void>(resolve => { releaseReady = resolve; });
  const readyRequest = new Promise<void>(resolve => { readyStarted = resolve; });
  await page.route('**/style/nested-b.css', async route => {
    cssStarted();
    await cssGate;
    await route.fulfill({ contentType: 'text/css', body: '#secondary h1 { color: rgb(20, 120, 60); }' });
  });
  await page.route('**/nested-ready-gate', async route => {
    readyStarted();
    await readyGate;
    await route.fulfill({ body: 'released' });
  });

  await page.goto('/a');
  await settle(page, 'a');
  const nested = await page.evaluate(async () => {
    const fixture = (window as unknown as { fixture: { secondary(): Promise<{ other: { id: string; history: { navigate(path: string): unknown }; loading: { value: boolean }; onError?: (error: unknown) => void }; stop(): void }> } }).fixture;
    const mount = await fixture.secondary();
    const errors: unknown[] = [];
    mount.other.onError = error => errors.push(error);
    Object.assign(window, { nestedMount: mount, nestedErrors: errors, nestedCssSamples: [] as unknown[], nestedCssPhase: 'initial' });
    const owner = mount.other.id;
    let running = true;
    const sample = () => requestAnimationFrame(() => {
      const root = document.querySelector('#secondary');
      const heading = root?.querySelector('h1');
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).filter(link => link.dataset.yv?.startsWith(owner));
      const active = links.filter(link => link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all');
      (window as unknown as { nestedCssSamples: unknown[] }).nestedCssSamples.push({
        phase: (window as unknown as { nestedCssPhase: string }).nestedCssPhase,
        body: heading?.textContent ?? null,
        color: heading ? getComputedStyle(heading).color : '',
        active: active.map(link => ({ href: link.getAttribute('href'), node: link, sheet: link.sheet })),
        primaryColor: getComputedStyle(document.querySelector('body > main h1')!).color,
      });
      if (running) sample();
    });
    sample();
    return { owner };
  });
  await expect(page.locator('#secondary h1')).toHaveText('a');
  await expect(page.locator('body > main h1')).toHaveText('a');
  await expect(page.locator('#secondary h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  await page.evaluate(() => {
    (window as unknown as { nestedCssPhase: string }).nestedCssPhase = 'candidate-css-pending';
    (window as unknown as { nestedMount: { other: { history: { navigate(path: string): unknown } } } }).nestedMount.other.history.navigate('/nested-b');
  });
  await cssRequest;
  await expect.poll(() => page.evaluate(() => (window as unknown as { nestedCssSamples: Array<{ phase: string; body: string | null; color: string }> }).nestedCssSamples.some(sample => sample.phase === 'candidate-css-pending' && sample.body === 'a' && sample.color === 'rgb(161, 0, 0)'))).toBe(true);
  await expect(page.locator('#secondary h1')).toHaveText('a');
  await expect(page.locator('#secondary h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  await expect(page.locator('body > main h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  releaseCss();
  await expect(page.locator('#secondary h1')).toHaveText('nested-b');
  await expect(page.locator('#secondary h1')).toHaveCSS('color', 'rgb(20, 120, 60)');
  await expect.poll(() => page.evaluate(() => (window as unknown as { nestedMount: { other: { loading: { value: boolean } } } }).nestedMount.other.loading.value)).toBe(false);
  const committed = await page.locator('link[rel="stylesheet"][href="/style/nested-b.css"]').evaluate(node => {
    const key = Symbol.for('yvee.nestedStyleIdentity');
    const item = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    item[key] = { node: item, sheet: item.sheet };
    return { ready: !!item.sheet };
  });
  expect(committed.ready).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { nestedCssPhase: string }).nestedCssPhase = 'candidate-bind-pending';
    (window as unknown as { nestedMount: { other: { history: { navigate(path: string): unknown } } } }).nestedMount.other.history.navigate('/nested-badready');
  });
  await readyRequest;
  await expect(page.locator('#secondary h1')).toHaveText('nested-badready');
  await expect(page.locator('#secondary h1')).toHaveCSS('color', 'rgb(180, 90, 0)');
  await expect.poll(() => page.evaluate(() => (window as unknown as { nestedCssSamples: Array<{ phase: string; body: string | null; color: string; active: Array<{ href: string | null }> }> }).nestedCssSamples.some(sample => sample.phase === 'candidate-bind-pending' && sample.body === 'nested-badready' && sample.color === 'rgb(180, 90, 0)' && sample.active.some(style => style.href === '/style/nested-badready.css')))).toBe(true);
  await expect(page.locator('body > main h1')).toHaveText('a');
  await expect(page.locator('body > main h1')).toHaveCSS('color', 'rgb(161, 0, 0)');
  releaseReady();
  await expect(page.locator('#secondary h1')).toHaveText('nested-b');
  await expect(page.locator('#secondary h1')).toHaveCSS('color', 'rgb(20, 120, 60)');
  await expect.poll(() => page.evaluate(() => (window as unknown as { nestedMount: { other: { loading: { value: boolean } } } }).nestedMount.other.loading.value)).toBe(false);

  const result = await page.evaluate(ownerId => {
    const target = window as unknown as { nestedMount: { other: { dispose(): void }; stop(): void }; nestedErrors: unknown[]; nestedCssSamples: Array<{ phase: string; body: string | null; color: string; active: Array<{ href: string | null; node: object; sheet: object | null }>; primaryColor: string }> };
    const link = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(item => item.dataset.yv?.startsWith(ownerId) && item.getAttribute('href') === '/style/nested-b.css')!;
    const identityKey = Symbol.for('yvee.nestedStyleIdentity');
    const saved = (link as HTMLLinkElement & Record<PropertyKey, unknown>)[identityKey] as { node: object; sheet: object | null };
    const samples = target.nestedCssSamples;
    return { errors: target.nestedErrors.length, sameNode: saved.node === link, sameSheet: saved.sheet === link.sheet, connected: link.isConnected, active: !!link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all', samples };
  }, nested.owner);
  expect(result.errors).toBe(1);
  expect(result.samples.some(sample => sample.phase === 'candidate-css-pending' && sample.body === 'a' && sample.color === 'rgb(161, 0, 0)'), JSON.stringify(result.samples)).toBe(true);
  expect(result.samples.some(sample => sample.phase === 'candidate-bind-pending' && sample.body === 'nested-badready' && sample.color === 'rgb(180, 90, 0)' && sample.active.some(style => style.href === '/style/nested-badready.css')), JSON.stringify(result.samples)).toBe(true);
  expect(result.samples.some(sample => sample.body === 'nested-b' && sample.color === 'rgb(20, 120, 60)' && sample.active.some(style => style.href === '/style/nested-b.css'))).toBe(true);
  expect(result.samples.filter(sample => sample.body !== null).every(sample => sample.primaryColor === 'rgb(161, 0, 0)')).toBe(true);
  expect(result).toMatchObject({ errors: 1, sameNode: true, sameSheet: true, connected: true, active: true });
  await page.evaluate(() => (window as unknown as { nestedMount: { stop(): void } }).nestedMount.stop());
});

test('region stylesheet cutover and failed bind preserve effective CSS and exact rollback identity', async ({ page }) => {
  let releaseHeadOnlyCss!: () => void;
  let headOnlyCssStarted!: () => void;
  const headOnlyCssGate = new Promise<void>(resolve => { releaseHeadOnlyCss = resolve; });
  const headOnlyCssRequest = new Promise<void>(resolve => { headOnlyCssStarted = resolve; });
  let releaseRightCss!: () => void;
  let rightCssStarted!: () => void;
  const rightCssGate = new Promise<void>(resolve => { releaseRightCss = resolve; });
  const rightCssRequest = new Promise<void>(resolve => { rightCssStarted = resolve; });
  let releaseBind!: () => void;
  let bindStarted!: () => void;
  const bindGate = new Promise<void>(resolve => { releaseBind = resolve; });
  const bindRequest = new Promise<void>(resolve => { bindStarted = resolve; });
  await page.route('**/style/region-right.css', async route => {
    rightCssStarted();
    await rightCssGate;
    await route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'body > main > main { color: rgb(20, 120, 60); }' });
  });
  await page.route('**/style/region-head-only.css', async route => {
    headOnlyCssStarted();
    await headOnlyCssGate;
    await route.fulfill({ contentType: 'text/css', headers: { 'cache-control': 'no-store' }, body: 'body > main > main { color: rgb(90, 40, 130); }' });
  });
  await page.route('**/region-bind-gate', async route => {
    bindStarted();
    await bindGate;
    await route.fulfill({ body: 'released' });
  });
  await page.goto('/a');
  await settle(page, 'a');
  await page.evaluate(() => (window as unknown as { fixture: { configureAnalyticsRegions(): void } }).fixture.configureAnalyticsRegions());
  await page.evaluate(() => window.fixture.app.history.navigate('/regions?tab=left'));
  await expect(page.getByText('left region', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  await expect(page.locator('body > main > main')).toHaveCSS('color', 'rgb(10, 30, 90)');
  const ownerId = await page.evaluate(() => (window as unknown as { fixture: { app: { id: string } } }).fixture.app.id);
  await page.evaluate(owner => {
    Object.assign(window, { regionCssPhase: 'region-left', regionCssSamples: [] as unknown[], regionCssErrors: [] as unknown[] });
    window.fixture.app.onError = error => (window as unknown as { regionCssErrors: unknown[] }).regionCssErrors.push(error);
    let running = true;
    const sample = () => requestAnimationFrame(() => {
      const root = document.querySelector('body > main > main');
      const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).filter(link => link.dataset.yv?.startsWith(owner));
      const active = links.filter(link => link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all');
      (window as unknown as { regionCssSamples: unknown[] }).regionCssSamples.push({
        phase: (window as unknown as { regionCssPhase: string }).regionCssPhase,
        body: root?.textContent?.trim() ?? '',
        color: root ? getComputedStyle(root).color : '',
        active: active.map(link => link.getAttribute('href')),
      });
      if (running) sample();
    });
    sample();
    (window as unknown as { stopRegionCssSamples?: () => void }).stopRegionCssSamples = () => { running = false; };
  }, ownerId);
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ body: string }> }).regionCssSamples.some(sample => sample.body.includes('left region')))).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { regionCssPhase: string }).regionCssPhase = 'head-only-css-pending';
    window.fixture.app.history.navigate('/regions?tab=headOnly');
  });
  await headOnlyCssRequest;
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string; body: string; color: string }> }).regionCssSamples.some(sample => sample.phase === 'head-only-css-pending' && sample.body.includes('left region') && sample.color === 'rgb(10, 30, 90)'))).toBe(true);
  releaseHeadOnlyCss();
  await expect(page.getByText('left region', { exact: true })).toBeVisible();
  await expect(page.locator('body > main > main')).toHaveCSS('color', 'rgb(90, 40, 130)');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  await page.evaluate(() => { (window as unknown as { regionCssPhase: string }).regionCssPhase = 'head-only-committed'; });
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string }> }).regionCssSamples.some(sample => sample.phase === 'head-only-committed'))).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { regionCssPhase: string }).regionCssPhase = 'right-css-pending';
    window.fixture.app.history.navigate('/regions?tab=right');
  });
  await rightCssRequest;
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string; body: string; color: string }> }).regionCssSamples.some(sample => sample.phase === 'right-css-pending' && sample.body.includes('left region') && sample.color === 'rgb(90, 40, 130)'))).toBe(true);
  releaseRightCss();
  await expect(page.getByText('right region', { exact: true })).toBeVisible();
  await expect(page.locator('body > main > main')).toHaveCSS('color', 'rgb(20, 120, 60)');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  const rightSheet = await page.locator('link[rel="stylesheet"][href="/style/region-right.css"]').evaluate(node => {
    const item = node as HTMLLinkElement & Record<PropertyKey, unknown>;
    const identity = Symbol.for('yvee.regionStyleIdentity');
    item[identity] = { node: item, sheet: item.sheet };
    return { connected: item.isConnected, loaded: !!item.sheet };
  });
  expect(rightSheet).toMatchObject({ connected: true, loaded: true });
  await page.evaluate(() => { (window as unknown as { regionCssPhase: string }).regionCssPhase = 'region-right'; });
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string }> }).regionCssSamples.some(sample => sample.phase === 'region-right'))).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { regionCssPhase: string }).regionCssPhase = 'region-bind-pending';
    window.fixture.app.history.navigate('/regions?tab=broken');
  });
  await bindRequest;
  await expect(page.getByText('broken region', { exact: true })).toBeVisible();
  await expect(page.locator('body > main > main')).toHaveCSS('color', 'rgb(180, 90, 0)');
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string; body: string; color: string; active: string[] }> }).regionCssSamples.some(sample => sample.phase === 'region-bind-pending' && sample.body.includes('broken region') && sample.color === 'rgb(180, 90, 0)' && sample.active.some(href => href?.endsWith('/style/region-broken.css'))))).toBe(true);
  releaseBind();
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssErrors: unknown[] }).regionCssErrors.length)).toBe(1);
  await expect(page.getByText('right region', { exact: true })).toBeVisible();
  await expect(page.locator('body > main > main')).toHaveCSS('color', 'rgb(20, 120, 60)');
  await expect.poll(() => page.evaluate(() => window.fixture.app.loading.value)).toBe(false);
  await page.evaluate(() => { (window as unknown as { regionCssPhase: string }).regionCssPhase = 'region-rollback'; });
  await expect.poll(() => page.evaluate(() => (window as unknown as { regionCssSamples: Array<{ phase: string }> }).regionCssSamples.some(sample => sample.phase === 'region-rollback'))).toBe(true);
  const result = await page.evaluate(owner => {
    const identity = Symbol.for('yvee.regionStyleIdentity');
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).filter(link => link.dataset.yv?.startsWith(owner));
    const restored = links.find(link => link.getAttribute('href') === '/style/region-right.css')!;
    const saved = (restored as HTMLLinkElement & Record<PropertyKey, unknown>)[identity] as { node: object; sheet: object | null };
    (window as unknown as { stopRegionCssSamples?: () => void }).stopRegionCssSamples?.();
    return {
      sameNode: saved.node === restored,
      sameSheet: saved.sheet === restored.sheet,
      restoredActive: !!restored.sheet && !restored.sheet.disabled && restored.sheet.media.mediaText !== 'not all',
      brokenActive: links.some(link => link.getAttribute('href') === '/style/region-broken.css' && !!link.sheet && !link.sheet.disabled && link.sheet.media.mediaText !== 'not all'),
      samples: (window as unknown as { regionCssSamples: Array<{ phase: string; body: string; color: string; active: string[] }> }).regionCssSamples,
    };
  }, ownerId);
  expect(result.samples.some(sample => sample.phase === 'region-left' && sample.body.includes('left region') && sample.color === 'rgb(10, 30, 90)' && sample.active.some(href => href?.endsWith('/style/region-left.css')))).toBe(true);
  expect(result.samples.some(sample => sample.phase === 'head-only-css-pending' && sample.body.includes('left region') && sample.color === 'rgb(10, 30, 90)' && sample.active.some(href => href?.endsWith('/style/region-left.css')))).toBe(true);
  expect(result.samples.some(sample => sample.phase === 'head-only-committed' && sample.body.includes('left region') && sample.color === 'rgb(90, 40, 130)' && sample.active.some(href => href?.endsWith('/style/region-head-only.css')))).toBe(true);
  expect(result.samples.some(sample => sample.phase === 'region-right' && sample.body.includes('right region') && sample.color === 'rgb(20, 120, 60)' && sample.active.some(href => href?.endsWith('/style/region-right.css')))).toBe(true);
  expect(result.samples.some(sample => sample.phase === 'region-rollback' && sample.body.includes('right region') && sample.color === 'rgb(20, 120, 60)' && sample.active.some(href => href?.endsWith('/style/region-right.css')))).toBe(true);
  expect(result).toMatchObject({ sameNode: true, sameSheet: true, restoredActive: true, brokenActive: false });
});
